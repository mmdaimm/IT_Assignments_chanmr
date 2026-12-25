# คู่มือติดตั้งระบบจัดการอุปกรณ์ IT บน server

ชุดติดตั้งนี้ build เมื่อ {{STAMP}} · เวอร์ชัน (commit) {{COMMIT}}

คู่มือนี้เขียนให้ทำตามได้แม้ไม่เคยติดตั้งระบบมาก่อน ทำทีละข้อตามลำดับ อย่าข้ามข้อ
ทุกข้อมีหัวข้อ **ตรวจ** บอกว่าต้องเห็นอะไร ถ้าไม่เห็นตามนั้น ให้หยุดและไปดู "ส่วนที่ 8 แก้ปัญหา" ก่อนทำข้อต่อไป

---

## สารบัญ
- ส่วนที่ 0 อ่านก่อนเริ่ม
- ส่วนที่ 1 สิ่งที่ต้องมีก่อนเริ่ม
- ส่วนที่ 2 สร้างช่อง LINE Login
- ส่วนที่ 3 ติดตั้งบน Ubuntu (ข้อ U1 ถึง U10)
- ส่วนที่ 4 ติดตั้งบน Windows (ข้อ W1 ถึง W10)
- ส่วนที่ 5 เริ่มใช้งานครั้งแรก
- ส่วนที่ 6 การดูแลประจำ และการกู้คืนข้อมูล
- ส่วนที่ 7 อัปเดตเป็นเวอร์ชันใหม่
- ส่วนที่ 8 แก้ปัญหา
- ส่วนที่ 9 ข้อห้ามด้านความปลอดภัย
- ภาคผนวก ก ไฟล์ .env ทุกไฟล์ (ความหมายของทุกค่า วิธีแก้ และวิธีสร้างเอง)

---

## ส่วนที่ 0 อ่านก่อนเริ่ม

### ระบบประกอบด้วยอะไร
เมื่อติดตั้งเสร็จ ในเครื่อง server จะมีโปรแกรมทำงาน 4 ตัว ส่งต่อกันแบบนี้

    ผู้ใช้ (มือถือ/คอมพิวเตอร์)
        │  https://โดเมนของระบบ
        ▼
    Caddy ........ รับการเชื่อมต่อจากอินเทอร์เน็ต ทำ HTTPS (กุญแจล็อกบนเว็บ) ให้เอง
        ▼
    หน้าเว็บ ...... โปรแกรมในโฟลเดอร์ frontend (รับเฉพาะในเครื่อง พอร์ต 3000)
        ▼
    API ......... โปรแกรมในโฟลเดอร์ api (รับเฉพาะในเครื่อง พอร์ต 4000)
        ▼
    MySQL ....... ฐานข้อมูล (รับเฉพาะในเครื่อง พอร์ต 3306)

มีแค่ Caddy ที่เปิดรับจากภายนอก (พอร์ต 80 และ 443) ตัวอื่นรับเฉพาะในเครื่อง จึงปลอดภัยกว่า

### คำศัพท์ที่จะเจอ
| คำ | ความหมาย |
|---|---|
| server | เครื่องคอมพิวเตอร์ที่เปิดทิ้งไว้ตลอดเพื่อให้ระบบทำงาน |
| โดเมน | ชื่อเว็บ เช่น it.example.com |
| DNS | ระบบที่จับคู่โดเมนกับหมายเลข IP ของ server |
| IP สาธารณะ | หมายเลขของ server ที่เครื่องจากอินเทอร์เน็ตเข้าถึงได้ |
| พอร์ต | ช่องทางเข้าของโปรแกรมในเครื่อง เช่น 443 = https |
| Terminal | หน้าจอพิมพ์คำสั่ง (Ubuntu) |
| Command Prompt (cmd) | หน้าจอพิมพ์คำสั่งของ Windows |
| Git Bash | หน้าจอพิมพ์คำสั่งแบบ Linux บน Windows (มากับโปรแกรม Git) ใช้สำรองข้อมูล |
| ไฟล์ .env | ไฟล์เก็บค่าตั้งค่าและรหัสลับของระบบ ห้ามส่งให้ใคร |

### วิธีอ่านกล่องคำสั่ง
- ข้อความในกล่องแบบนี้ คือคำสั่ง ให้คัดลอกไปวางในหน้าจอพิมพ์คำสั่งแล้วกด Enter

      ตัวอย่างคำสั่ง

- ถ้ากล่องมีหลายบรรทัด วางทีละบรรทัด หรือวางทั้งกล่องก็ได้ (ยกเว้นที่คู่มือบอกให้วางทั้งกล่อง)
- ข้อความในวงเล็บแหลม เช่น `<โดเมน>` ต้องเปลี่ยนเป็นค่าจริง และไม่ต้องพิมพ์วงเล็บ
  เช่น `ping <โดเมน>` ถ้าโดเมนคือ it.example.com ให้พิมพ์ `ping it.example.com`
- Ubuntu: วางข้อความใน Terminal ด้วยการคลิกขวา หรือ Ctrl+Shift+V
- คำสั่งที่ขึ้นต้นด้วย `sudo` อาจถามรหัสผ่าน ให้พิมพ์รหัสผ่านของ user ที่ใช้เข้าเครื่องแล้วกด Enter
  (ตอนพิมพ์จะไม่เห็นตัวอักษรขึ้น เป็นเรื่องปกติ)

### เลือกแบบติดตั้ง
ทำ ส่วนที่ 1 และ 2 ก่อน แล้วเลือกทำ **ส่วนที่ 3 (Ubuntu)** หรือ **ส่วนที่ 4 (Windows)** อย่างใดอย่างหนึ่ง แล้วทำส่วนที่ 5 ต่อ

| | Ubuntu (แนะนำ) | Windows |
|---|---|---|
| เหมาะกับ | server เช่า (VPS/cloud) หรือเครื่องที่ลง Ubuntu ได้ | มีเครื่อง Windows อยู่แล้ว |
| ความยาก | พิมพ์คำสั่งอย่างเดียว | ต้องดาวน์โหลดและติดตั้งโปรแกรมหลายตัว |
| ความปลอดภัย | ดีกว่า (โปรแกรมทำงานด้วยสิทธิ์จำกัด) | ต้องดูแล Windows Update เอง |

ใช้เวลาประมาณ 1 ถึง 2 ชั่วโมง (ไม่รวมเวลารอ DNS)

---

## ส่วนที่ 1 สิ่งที่ต้องมีก่อนเริ่ม

ติ๊กให้ครบทุกข้อก่อนเริ่มติดตั้ง

**1.1 เครื่อง server**
- [ ] Ubuntu 24.04 LTS (64-bit) หรือ Windows 10/11/Server 2019 ขึ้นไป (64-bit)
- [ ] CPU 2 core ขึ้นไป · RAM 4 GB ขึ้นไป · พื้นที่ว่าง 40 GB ขึ้นไป
- [ ] เปิดทิ้งไว้ได้ตลอด 24 ชั่วโมง (ปิดเครื่อง = ทุกคนใช้ระบบไม่ได้)
- [ ] มีบัญชีผู้ดูแลเครื่อง (Ubuntu: user ที่ใช้ sudo ได้ · Windows: บัญชี Administrator)

**1.2 การเชื่อมต่ออินเทอร์เน็ต** (จำเป็น เพราะ LINE ต้องเรียกกลับมาที่ระบบผ่าน https)
- [ ] server มี IP สาธารณะแบบคงที่ (fixed IP)
  - server เช่า: ได้มาพร้อมเครื่อง ดูในหน้าควบคุมของผู้ให้บริการ
  - server ในบริษัท: ขอ fixed IP จากผู้ให้บริการอินเทอร์เน็ต และให้ผู้ดูแลเครือข่าย
    ตั้งเราเตอร์ส่งต่อ (port forward) พอร์ต 80 และ 443 มาที่ server เครื่องนี้
- [ ] จด IP สาธารณะไว้: ____________________

**1.3 โดเมน**
- [ ] มีโดเมนแล้ว เช่น ซื้อ example.com และจะใช้ชื่อย่อย it.example.com กับระบบนี้
- [ ] เข้าไปที่หน้าจัดการ DNS ของผู้ให้บริการโดเมน แล้วเพิ่มรายการ (record) ดังนี้

  | ช่อง | ใส่ |
  |---|---|
  | Type (ชนิด) | A |
  | Name / Host (ชื่อ) | it (ส่วนหน้าของโดเมนที่จะใช้) |
  | Value / Points to (ค่า) | IP สาธารณะจากข้อ 1.2 |
  | TTL | ค่าเริ่มต้น |

- [ ] **ตรวจ:** รอ 5 ถึง 30 นาที แล้วเปิดหน้าจอพิมพ์คำสั่งบนคอมพิวเตอร์เครื่องไหนก็ได้ พิมพ์

      nslookup <โดเมน>

  ต้องเห็นบรรทัด `Address:` เป็น IP สาธารณะของ server (ถ้ายังไม่ขึ้น รออีกสักพัก บางที่ใช้เวลาหลายชั่วโมง)
- [ ] จดโดเมนไว้: ____________________

**1.4 อื่น ๆ**
- [ ] บัญชี LINE ส่วนตัว (ใช้สร้างช่อง LINE Login ในส่วนที่ 2)
- [ ] ไฟล์ชุดติดตั้ง `{{PKG}}` (ไฟล์ที่มาพร้อมคู่มือนี้)
- [ ] ที่เก็บรหัสลับนอกเครื่อง server เช่น โปรแกรมจัดการรหัสผ่าน หรือกระดาษที่เก็บในตู้ล็อก
  (ข้อ U7/W5 จะได้รหัสลับ 2 ค่าที่ต้องจดเก็บ ถ้าหายจะกู้ข้อมูลไม่ได้)

---

## ส่วนที่ 2 สร้างช่อง LINE Login

พนักงานทุกคนเข้าระบบด้วยบัญชี LINE จึงต้องสร้าง "ช่อง LINE Login" ของบริษัทก่อน

1. เปิด https://developers.line.biz/console/ แล้วกด **Log in with LINE** เข้าด้วยบัญชี LINE ของคุณ
   (ครั้งแรกจะให้กรอกชื่อและอีเมล เพื่อสมัครเป็นนักพัฒนา กรอกแล้วกดยอมรับ)
2. กด **Create a new provider** ตั้งชื่อเป็นชื่อบริษัท แล้วกด **Create**
3. ในหน้า provider กด **Create a new channel** แล้วเลือก **LINE Login**
4. กรอกข้อมูล
   - Region to provide the service: **Thailand**
   - Channel name: ชื่อระบบ เช่น `IT Equipment` (พนักงานจะเห็นชื่อนี้ตอนกดเข้าระบบ)
   - Channel description: คำอธิบายสั้น ๆ
   - App types: ติ๊ก **Web app**
   - Email address: อีเมลผู้ดูแล
   - ติ๊กยอมรับเงื่อนไข แล้วกด **Create**
5. เปิดแท็บ **Basic settings** จดค่า 2 ค่านี้ไว้ (ใช้ในข้อ U7/W5)
   - **Channel ID** (ตัวเลข): ____________________
   - **Channel secret** (กดปุ่มแสดง แล้วคัดลอก): ____________________
6. เปิดแท็บ **LINE Login** หาช่อง **Callback URL** กด **Edit** แล้วใส่

       https://<โดเมน>/api/auth/line/callback

   แล้วกด **Update** (ต้องพิมพ์ให้ตรงทุกตัวอักษร ไม่มีช่องว่าง ไม่มี / ท้าย)
7. ด้านบนของหน้าช่องจะเห็นสถานะ **Developing** ปล่อยไว้ก่อน จะเปลี่ยนเป็น Published ในข้อ 5.5
   (ระหว่างเป็น Developing มีแค่คุณ (ผู้สร้างช่อง) ที่เข้าระบบด้วย LINE ได้)

**ตรวจ:** มี Channel ID, Channel secret และตั้ง Callback URL แล้ว

---

## ส่วนที่ 3 ติดตั้งบน Ubuntu

ทำส่วนนี้เฉพาะเมื่อ server เป็น Ubuntu (ถ้าใช้ Windows ข้ามไปส่วนที่ 4)
ระบบจะถูกติดตั้งที่ `/opt/mrm` ไฟล์อัปโหลดเก็บที่ `/var/lib/mrm/uploads` ไฟล์สำรองเก็บที่ `/var/backups/mrm`

### U1. เข้าใช้งาน server
- นั่งหน้าเครื่อง: เปิดโปรแกรม **Terminal**
- server เช่า หรือเข้าจากคอมพิวเตอร์ Windows: เปิด **PowerShell** บนคอมพิวเตอร์ของคุณ แล้วพิมพ์

      ssh <ชื่อuser>@<IP สาธารณะ>

  ครั้งแรกจะถาม `Are you sure you want to continue connecting` ให้พิมพ์ `yes` แล้วกด Enter และใส่รหัสผ่าน

**ตรวจ:** เห็นบรรทัดรอคำสั่งลงท้ายด้วย `$`

### U2. อัปเดตเครื่อง ตั้งเวลาไทย และเปิด firewall
วางทีละบรรทัด (บรรทัดแรกอาจใช้เวลาหลายนาที)

    sudo apt update && sudo apt upgrade -y
    sudo timedatectl set-timezone Asia/Bangkok
    sudo ufw allow OpenSSH
    sudo ufw allow 80/tcp
    sudo ufw allow 443/tcp
    sudo ufw --force enable

**ตรวจ:** พิมพ์ `date` ต้องได้เวลาไทยปัจจุบัน และ `sudo ufw status` ต้องเห็น `Status: active`
พร้อม OpenSSH, 80/tcp, 443/tcp เป็น ALLOW

### U3. ติดตั้ง Node.js 22

    curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
    sudo apt install -y nodejs

**ตรวจ:** พิมพ์ `node -v` ต้องได้ตัวเลขขึ้นต้นด้วย `v22`

### U4. ติดตั้ง MySQL และตั้งเวลาไทย

    sudo apt install -y mysql-server

แล้ววางกล่องนี้ **ทั้งกล่องในครั้งเดียว** (ตั้งเวลาฐานข้อมูลเป็นเวลาไทย และรับเฉพาะในเครื่อง)

    sudo tee /etc/mysql/mysql.conf.d/zz-mrm.cnf > /dev/null <<'EOF'
    [mysqld]
    default-time-zone = '+07:00'
    bind-address = 127.0.0.1
    EOF

แล้วเปิด MySQL ใหม่

    sudo systemctl restart mysql
    sudo mysql -e "SELECT NOW(), @@version"

**ตรวจ:** เห็นตารางที่มีเวลาไทยปัจจุบัน และเวอร์ชันขึ้นต้นด้วย 8

### U5. ติดตั้ง Caddy (ตัวทำ HTTPS)
วางทีละบรรทัด

    sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
    sudo chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
    sudo apt update
    sudo apt install -y caddy

**ตรวจ:** พิมพ์ `caddy version` ต้องเห็นเลขเวอร์ชันขึ้นต้นด้วย v2

### U6. นำชุดติดตั้งขึ้น server
**6.1 ส่งไฟล์ขึ้น server** (ถ้าไฟล์อยู่บน server แล้ว ข้ามไป 6.2)
บนคอมพิวเตอร์ Windows ที่มีไฟล์ `{{PKG}}` เปิด PowerShell ในโฟลเดอร์ที่มีไฟล์
(ใน File Explorer: คลิกขวาที่ว่างในโฟลเดอร์ แล้วเลือก Open in Terminal) แล้วพิมพ์

    scp {{PKG}} <ชื่อuser>@<IP สาธารณะ>:/tmp/

ใส่รหัสผ่านเมื่อถาม (หรือใช้โปรแกรม WinSCP ลากไฟล์ไปไว้ที่ /tmp ของ server ก็ได้)

**6.2 แตกไฟล์และสร้าง user ของระบบ** (กลับมาที่หน้าจอของ server)

    sudo useradd --system --home /opt/mrm --shell /usr/sbin/nologin mrm
    sudo mkdir -p /opt/mrm
    sudo tar -xzf /tmp/{{PKG}} -C /opt/mrm --strip-components=1
    ls /opt/mrm

**ตรวจ:** คำสั่งสุดท้ายต้องเห็น `api  backup.sh  database  DEPLOY.md  frontend  native`

### U7. ตั้งค่าระบบและสร้างฐานข้อมูล
**7.1 รันตัวช่วยตั้งค่า**

    cd /opt/mrm
    sudo node native/setup.mjs

ตัวช่วยจะถาม 3 ข้อ พิมพ์คำตอบแล้วกด Enter ทีละข้อ
1. โดเมนของระบบ (จากข้อ 1.3 เช่น `it.example.com`)
2. LINE Channel ID (จากข้อ 2.5)
3. LINE Channel secret (จากข้อ 2.5)

ตัวช่วยจะสร้างรหัสผ่านและไฟล์ตั้งค่าทั้งหมดให้ (`api/.env` และ `frontend/.env` · ความหมายของแต่ละค่าดูภาคผนวก ก
ไม่ต้องแก้) แล้วแสดงกรอบ "จดค่าต่อไปนี้"
**ให้จด DATA_ENCRYPTION_KEY, BACKUP_PASSWORD และ SETUP_CODE เก็บไว้ทันที** (ดูข้อ 1.4)
ถ้า server เสียแล้วไม่มี 2 ค่าแรก ไฟล์สำรองจะเปิดไม่ได้และข้อมูลบางส่วนจะอ่านไม่ได้ตลอดไป

**7.2 สร้างฐานข้อมูล**

    sudo mysql -e "source /opt/mrm/native/create-db-filled.sql"
    sudo mysql it_support < database/01-schema.sql
    sudo rm native/create-db-filled.sql

**7.3 สร้างโฟลเดอร์และกำหนดสิทธิ์** (วางทีละบรรทัด)

    sudo mkdir -p /etc/mrm /var/lib/mrm/uploads /var/backups/mrm /opt/mrm/frontend/.next/cache
    sudo cp /var/lib/mysql/ca.pem /etc/mrm/mysql-ca.pem
    sudo chmod 644 /etc/mrm/mysql-ca.pem
    sudo chown -R mrm:mrm /var/lib/mrm/uploads /opt/mrm/frontend/.next/cache
    sudo chown root:mrm /opt/mrm/api/.env /opt/mrm/frontend/.env
    sudo chmod 640 /opt/mrm/api/.env /opt/mrm/frontend/.env
    sudo chmod 700 /var/backups/mrm /opt/mrm/backup.sh

**ตรวจ:**

    sudo mysql -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='it_support'"

ต้องได้ตัวเลขมากกว่า 10

### U8. ทดลองเปิดระบบ แล้วตั้งให้เปิดเองทุกครั้งที่เปิดเครื่อง
**8.1 ทดลองเปิด API ด้วยมือ**

    cd /opt/mrm/api
    sudo -u mrm node --env-file=.env dist/server.js

**ตรวจ:** ภายใน 10 วินาทีต้องเห็นข้อความ `migrations ok` และ `Server listening at http://127.0.0.1:4000`
แล้วกด **Ctrl+C** เพื่อปิด (ถ้าเห็นคำว่า error ให้ดูส่วนที่ 8)

**8.2 ติดตั้งเป็นบริการของระบบ**

    sudo cp /opt/mrm/native/mrm-api.service /opt/mrm/native/mrm-web.service /etc/systemd/system/
    sudo systemctl daemon-reload
    sudo systemctl enable --now mrm-api mrm-web

**ตรวจ:** รอ 10 วินาทีแล้วพิมพ์

    systemctl is-active mrm-api mrm-web
    curl http://127.0.0.1:3000/api/health

ต้องได้ `active` 2 บรรทัด และ `{"status":"ok","db":"up"}`

### U9. เปิด HTTPS

    sudo cp /opt/mrm/native/Caddyfile /etc/caddy/Caddyfile
    sudo systemctl reload caddy

**ตรวจ:** รอ 1 นาที แล้วเปิดเบราว์เซอร์ที่ไหนก็ได้ ไปที่ `https://<โดเมน>/api/health`
ต้องเห็น `{"status":"ok","db":"up"}` และมีรูปกุญแจที่ช่องที่อยู่เว็บ
(ถ้าขึ้นว่าเชื่อมต่อไม่ปลอดภัย หรือเปิดไม่ได้ ดูส่วนที่ 8 หัวข้อ HTTPS)

### U10. ตั้งสำรองข้อมูลอัตโนมัติ
**10.1 ทดลองสำรองด้วยมือ**

    sudo bash /opt/mrm/backup.sh

**ตรวจ:** เห็น `ฐานข้อมูล: /var/backups/mrm/db-....sql.gz.gpg` และ `สำรองเสร็จ`

**10.2 ตั้งให้สำรองทุกวันเวลา 02:00** (ลบไฟล์ที่เก่ากว่า 30 วันให้เอง)

    echo '0 2 * * * root bash /opt/mrm/backup.sh >> /var/log/mrm-backup.log 2>&1' | sudo tee /etc/cron.d/mrm-backup

**ตรวจ:** วันรุ่งขึ้นพิมพ์ `sudo ls -l /var/backups/mrm` ต้องเห็นไฟล์ของวันนั้น

ติดตั้งบน Ubuntu เสร็จแล้ว ไปต่อที่ **ส่วนที่ 5**

---

## ส่วนที่ 4 ติดตั้งบน Windows

ทำส่วนนี้เฉพาะเมื่อ server เป็น Windows (ถ้าใช้ Ubuntu ทำส่วนที่ 3 แล้วข้ามมาส่วนที่ 5)
ระบบจะถูกติดตั้งที่ `C:\mrm-server` ข้อมูล (ไฟล์อัปโหลด ไฟล์สำรอง log) อยู่ที่ `C:\mrm-data`
โปรแกรมเสริมอยู่ที่ `C:\mrm-tools` · **ใช้ที่อยู่ตามนี้ทุกตัวอักษร** เพราะไฟล์ตั้งค่าอ้างที่อยู่เหล่านี้

**วิธีเปิด Command Prompt แบบผู้ดูแล** (ใช้หลายข้อ): กดปุ่ม Windows พิมพ์ `cmd`
คลิกขวาที่ **Command Prompt** แล้วเลือก **Run as administrator** และกด Yes

### W1. ติดตั้งโปรแกรมที่ต้องใช้
ติดตั้งตามลำดับ

**1) Node.js 22**
1. เปิด https://nodejs.org/en/download
2. เลือกเวอร์ชัน **v22 (LTS)** และ Windows Installer (.msi) แล้วดาวน์โหลด
3. เปิดไฟล์ กด Next ไปเรื่อย ๆ ใช้ค่าเริ่มต้นทั้งหมด แล้วกด Install

**2) Git for Windows** (ใช้ Git Bash ตอนสำรองข้อมูล)
1. เปิด https://git-scm.com/download/win แล้วดาวน์โหลด **64-bit Git for Windows Setup**
2. เปิดไฟล์ กด Next ไปเรื่อย ๆ ใช้ค่าเริ่มต้นทั้งหมด แล้วกด Install

**3) MySQL 8.4**
1. เปิด https://dev.mysql.com/downloads/mysql/
2. ช่อง Select Version เลือก **8.4.x LTS** · ช่อง Select Operating System เลือก **Microsoft Windows**
3. ที่แถว **Windows (x86, 64-bit), MSI Installer** กด Download แล้วกด **No thanks, just start my download**
4. เปิดไฟล์ เลือก **Typical** แล้วกด Install
5. เมื่อติดตั้งเสร็จ ติ๊ก **Run MySQL Configurator** แล้วกด Finish หน้าตั้งค่าจะเปิดขึ้น
   - **Type and Networking:** Config Type เลือก **Server Computer** · Port ใช้ **3306**
     ถ้ามีช่อง **Open Windows Firewall ports for network access** ให้ **เอาเครื่องหมายถูกออก**
   - **Accounts and Roles:** ตั้งรหัสผ่านของ root (ผู้ดูแลฐานข้อมูล) แล้ว **จดไว้** ไม่ต้องเพิ่ม user อื่น
   - **Windows Service:** ติ๊ก Configure MySQL Server as a Windows Service และ Start the MySQL Server at System Startup
     **จดชื่อ Windows Service Name** (ปกติคือ `MySQL84`): ____________________
   - **Sample Databases:** ไม่ต้องเลือก
   - กด Next / Execute จนเสร็จ แล้วกด Finish

**4) Caddy** (ตัวทำ HTTPS)
1. สร้างโฟลเดอร์ `C:\mrm-tools`
2. เปิด https://caddyserver.com/download เลือก Platform **Windows amd64** แล้วกด Download
3. เปลี่ยนชื่อไฟล์ที่ได้เป็น `caddy.exe` แล้วย้ายไปไว้ที่ `C:\mrm-tools\caddy.exe`

**5) NSSM** (ตัวช่วยให้โปรแกรมเปิดเองตอนเปิดเครื่อง)
1. เปิด https://nssm.cc/download แล้วดาวน์โหลด **nssm 2.24** (ไฟล์ zip)
2. แตกไฟล์ zip (คลิกขวา > Extract All) แล้วเปิดโฟลเดอร์ `win64`
3. คัดลอก `nssm.exe` ไปไว้ที่ `C:\mrm-tools\nssm.exe`

**ตรวจ:** เปิด Command Prompt **ใหม่** (ปิดอันเก่าก่อน) แล้วพิมพ์ทีละบรรทัด

    node -v
    "C:\Program Files\Git\bin\bash.exe" --version
    C:\mrm-tools\caddy.exe version
    C:\mrm-tools\nssm.exe version

ต้องได้ `v22...`, `GNU bash...`, `v2...` และ `NSSM 2.24...` ตามลำดับ

### W2. ตั้งเวลาไทยและจำกัดการเชื่อมต่อของ MySQL
1. กดปุ่ม Windows พิมพ์ `notepad` คลิกขวาที่ **Notepad** แล้วเลือก **Run as administrator**
2. ใน Notepad กด File > Open ที่ช่อง File name วางที่อยู่นี้แล้วกด Open

       C:\ProgramData\MySQL\MySQL Server 8.4\my.ini

   (ถ้าไม่เจอ ให้ดูว่าเวอร์ชันในชื่อโฟลเดอร์ตรงกับที่ติดตั้งไหม)
3. กด Ctrl+F ค้นหา `[mysqld]` แล้วเพิ่ม 2 บรรทัดนี้ไว้ใต้บรรทัด `[mysqld]`

       default-time-zone='+07:00'
       bind-address=127.0.0.1

   ถ้าในไฟล์มีบรรทัดที่ขึ้นต้นด้วย `bind-address` อยู่แล้ว ให้ลบบรรทัดเดิมออก
4. กด Ctrl+S บันทึก แล้วปิด Notepad
5. เปิด Command Prompt แบบผู้ดูแล แล้วเปิด MySQL ใหม่ (เปลี่ยน MySQL84 ถ้าชื่อบริการไม่ตรง)

       net stop MySQL84
       net start MySQL84

**ตรวจ:** พิมพ์คำสั่งนี้ ใส่รหัสผ่าน root เมื่อถาม

    "C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe" -u root -p -e "SELECT NOW(), @@version"

ต้องเห็นเวลาไทยปัจจุบัน และเวอร์ชัน 8.4

### W3. ปรับเครื่องให้พร้อมเป็น server
ใน Command Prompt แบบผู้ดูแล วางทีละบรรทัด

    powercfg /change standby-timeout-ac 0
    powercfg /change hibernate-timeout-ac 0
    powercfg /hibernate off
    netsh advfirewall firewall add rule name="MRM web (HTTP/HTTPS)" dir=in action=allow protocol=TCP localport=80,443

- 3 บรรทัดแรก: ไม่ให้เครื่องหลับหรือไฮเบอร์เนต (เครื่องหลับ = ระบบใช้ไม่ได้) ถ้าเป็นโน้ตบุ๊ก ให้เสียบสายชาร์จไว้ตลอด
- บรรทัดสุดท้าย: เปิดพอร์ต 80 และ 443 ให้คนภายนอกเข้าเว็บได้ (เปิดเฉพาะ 2 พอร์ตนี้)
- ตั้ง Windows Update ให้รีสตาร์ตนอกเวลางาน: Settings > Windows Update > Advanced options > Active hours

**ตรวจ:** คำสั่งสุดท้ายต้องขึ้น `Ok.`

### W4. นำชุดติดตั้งเข้าเครื่อง
1. คัดลอกไฟล์ `{{PKG}}` มาไว้ที่ `C:\` (ผ่าน USB หรือแชร์ไฟล์)
2. ใน Command Prompt แบบผู้ดูแล

       mkdir C:\mrm-server
       C:\Windows\System32\tar.exe -xzf C:\{{PKG}} -C C:\mrm-server --strip-components=1
       dir C:\mrm-server

**ตรวจ:** เห็นโฟลเดอร์ `api`, `database`, `frontend`, `native` และไฟล์ `backup.sh`, `DEPLOY.md`

### W5. ตั้งค่าระบบและสร้างฐานข้อมูล
**5.1 รันตัวช่วยตั้งค่า** (Command Prompt แบบผู้ดูแล)

    cd /d C:\mrm-server
    node native\setup.mjs

ตัวช่วยจะถาม 3 ข้อ พิมพ์คำตอบแล้วกด Enter ทีละข้อ
1. โดเมนของระบบ (จากข้อ 1.3 เช่น `it.example.com`)
2. LINE Channel ID (จากข้อ 2.5)
3. LINE Channel secret (จากข้อ 2.5)

ตัวช่วยจะสร้างรหัสผ่าน ไฟล์ตั้งค่า (`api\.env` และ `frontend\.env` · ความหมายของแต่ละค่าดูภาคผนวก ก ไม่ต้องแก้)
และโฟลเดอร์ `C:\mrm-data` ให้ แล้วแสดงกรอบ "จดค่าต่อไปนี้"
**ให้จด DATA_ENCRYPTION_KEY, BACKUP_PASSWORD และ SETUP_CODE เก็บไว้ทันที** (ดูข้อ 1.4)
ถ้าเครื่องเสียแล้วไม่มี 2 ค่าแรก ไฟล์สำรองจะเปิดไม่ได้และข้อมูลบางส่วนจะอ่านไม่ได้ตลอดไป

ถ้ามีข้อความ "ยังไม่พบไฟล์ ca.pem ของ MySQL" ให้ดูส่วนที่ 8 หัวข้อ ca.pem

**5.2 สร้างฐานข้อมูล** ใส่รหัสผ่าน root ของ MySQL เมื่อถาม (ถาม 2 ครั้ง)

    "C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe" -u root -p --default-character-set=utf8mb4 < native\create-db-filled.sql
    "C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe" -u root -p --default-character-set=utf8mb4 it_support < database\01-schema.sql
    del native\create-db-filled.sql

**5.3 ล็อกไฟล์รหัสลับและข้อมูล** ให้เฉพาะผู้ดูแลเครื่องและบริการของระบบเปิดได้

    icacls C:\mrm-server\api\.env /inheritance:r /grant:r Administrators:F SYSTEM:F
    icacls C:\mrm-data /inheritance:r /grant:r Administrators:(OI)(CI)F SYSTEM:(OI)(CI)F

**ตรวจ:**

    "C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe" -u root -p -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='it_support'"

ต้องได้ตัวเลขมากกว่า 10 และคำสั่ง icacls ต้องขึ้น `Successfully processed 1 files`

### W6. ทดลองเปิด API ด้วยมือ

    cd /d C:\mrm-server\api
    node --env-file=.env dist\server.js

**ตรวจ:** ภายใน 10 วินาทีต้องเห็นข้อความ `migrations ok` และ `Server listening at http://127.0.0.1:4000`
แล้วกด **Ctrl+C** เพื่อปิด (ถ้าเห็นคำว่า error ให้ดูส่วนที่ 8)

### W7. ตั้งให้ระบบเปิดเองทุกครั้งที่เปิดเครื่อง
ใน Command Prompt แบบผู้ดูแล วางทีละบรรทัด

**API**

    cd /d C:\mrm-tools
    nssm install mrm-api "C:\Program Files\nodejs\node.exe" "--env-file=.env dist\server.js"
    nssm set mrm-api AppDirectory C:\mrm-server\api
    nssm set mrm-api AppStdout C:\mrm-data\logs\api.log
    nssm set mrm-api AppStderr C:\mrm-data\logs\api.log
    nssm set mrm-api AppRotateFiles 1
    nssm set mrm-api AppRotateBytes 10485760
    nssm set mrm-api DependOnService MySQL84
    nssm start mrm-api

(บรรทัด DependOnService ให้ API รอ MySQL เปิดก่อน เปลี่ยน MySQL84 ถ้าชื่อบริการที่จดในข้อ W1 ไม่ตรง)

**หน้าเว็บ**

    nssm install mrm-web "C:\Program Files\nodejs\node.exe" "--env-file=.env server.js"
    nssm set mrm-web AppDirectory C:\mrm-server\frontend
    nssm set mrm-web AppStdout C:\mrm-data\logs\web.log
    nssm set mrm-web AppStderr C:\mrm-data\logs\web.log
    nssm set mrm-web AppRotateFiles 1
    nssm set mrm-web AppRotateBytes 10485760
    nssm start mrm-web

**ตรวจ:** รอ 10 วินาที แล้วเปิดเบราว์เซอร์บนเครื่อง server ไปที่ `http://127.0.0.1:3000/api/health`
ต้องเห็น `{"status":"ok","db":"up"}`

### W8. เปิด HTTPS

    nssm install mrm-caddy C:\mrm-tools\caddy.exe "run --config C:\mrm-server\native\Caddyfile"
    nssm set mrm-caddy AppDirectory C:\mrm-tools
    nssm set mrm-caddy AppStdout C:\mrm-data\logs\caddy.log
    nssm set mrm-caddy AppStderr C:\mrm-data\logs\caddy.log
    nssm set mrm-caddy AppRotateFiles 1
    nssm set mrm-caddy AppRotateBytes 10485760
    nssm start mrm-caddy

**ตรวจ:** รอ 1 นาที แล้วเปิดเบราว์เซอร์ (มือถือที่ปิด Wi-Fi ก็ได้) ไปที่ `https://<โดเมน>/api/health`
ต้องเห็น `{"status":"ok","db":"up"}` และมีรูปกุญแจที่ช่องที่อยู่เว็บ
(ถ้าเปิดไม่ได้ ดูส่วนที่ 8 หัวข้อ HTTPS)

### W9. ตั้งสำรองข้อมูลอัตโนมัติ
**9.1 ทดลองสำรองด้วยมือ:** กดปุ่ม Windows พิมพ์ `Git Bash` คลิกขวาแล้วเลือก **Run as administrator** แล้วพิมพ์

    bash /c/mrm-server/backup.sh

**ตรวจ:** เห็น `ฐานข้อมูล: /c/mrm-data/backup/db-....sql.gz.gpg` และ `สำรองเสร็จ`

**9.2 ตั้งให้สำรองทุกวันเวลา 02:00** (Command Prompt แบบผู้ดูแล · ลบไฟล์ที่เก่ากว่า 30 วันให้เอง)

    schtasks /create /tn "MRM Backup" /tr "C:\mrm-server\native\backup-task.cmd" /sc daily /st 02:00 /ru SYSTEM /f
    schtasks /run /tn "MRM Backup"

**ตรวจ:** รอ 1 นาที แล้วเปิดโฟลเดอร์ `C:\mrm-data\backup` ต้องมีไฟล์ใหม่ 2 ไฟล์
(ถ้าไม่มี เปิดดูข้อความใน `C:\mrm-data\logs\backup.log`)

### W10. ตรวจรวม
รีสตาร์ตเครื่อง 1 ครั้ง แล้ว (ไม่ต้อง log in เข้า Windows) ใช้มือถือเปิด `https://<โดเมน>/api/health`
ต้องได้ `{"status":"ok","db":"up"}` แปลว่าระบบเปิดเองได้หลังเปิดเครื่อง

ติดตั้งบน Windows เสร็จแล้ว ไปต่อที่ **ส่วนที่ 5**

---

## ส่วนที่ 5 เริ่มใช้งานครั้งแรก

### 5.1 สร้างพนักงาน IT คนแรก (ตัวคุณเอง)
1. เปิด `https://<โดเมน>/setup`
2. กรอก **รหัสติดตั้ง** = SETUP_CODE ที่จดไว้ในข้อ U7/W5
3. กรอกรหัสพนักงาน ชื่อ นามสกุล และ **เบอร์โทรจริงของคุณ** (ใช้ผูกบัญชี LINE ในข้อ 5.3)
4. กดบันทึก จะเข้าระบบได้ทันที

### 5.2 ปิดรหัสติดตั้ง
หน้า /setup ปิดเองแล้วเมื่อมี IT ในระบบ แต่ให้ลบรหัสออกจากไฟล์ตั้งค่าด้วย

**Ubuntu**

    sudo nano /opt/mrm/api/.env

ใช้ลูกศรเลื่อนไปที่บรรทัด `SETUP_CODE=...` กด **Ctrl+K** (ลบทั้งบรรทัด) แล้วกด **Ctrl+O**, Enter, **Ctrl+X** (บันทึกแล้วออก) จากนั้น

    sudo systemctl restart mrm-api

**Windows** (Command Prompt แบบผู้ดูแล)

    notepad C:\mrm-server\api\.env

ลบบรรทัด `SETUP_CODE=...` ทั้งบรรทัด กด Ctrl+S แล้วปิด Notepad จากนั้น

    C:\mrm-tools\nssm.exe restart mrm-api

### 5.3 ทดสอบเข้าระบบด้วย LINE
1. ใช้มือถือเปิด `https://<โดเมน>/login` แล้วกดเข้าด้วย LINE
2. ระบบจะให้ผูกบัญชี กรอกรหัสพนักงานและเบอร์โทรเดียวกับข้อ 5.1
3. เข้าระบบได้ และเห็นเมนูของ IT

### 5.4 ตั้งค่าเริ่มต้นในระบบ
เข้าเมนู **ตั้งค่า** แล้วเพิ่มรายการที่บริษัทใช้: แผนก (ต้องมีแผนกชื่อ `IT` สำหรับเจ้าหน้าที่ IT),
สถานที่ทำงาน, ประเภทอุปกรณ์ จากนั้นเพิ่มพนักงานและอุปกรณ์ (เพิ่มทีละรายการ หรือนำเข้าจาก Excel)

### 5.5 เปิดให้พนักงานทุกคนเข้าด้วย LINE
กลับไปที่ https://developers.line.biz/console/ เปิดช่อง LINE Login ของระบบ
กดที่สถานะ **Developing** ด้านบน แล้วเลือก **Publish**
(ถ้าไม่ทำ พนักงานคนอื่นจะเข้าระบบด้วย LINE ไม่ได้)

### 5.6 ตรวจรวมหลังติดตั้ง
- [ ] `https://<โดเมน>/api/health` ได้ `{"status":"ok","db":"up"}`
- [ ] พิมพ์ `http://<โดเมน>` (ไม่มี s) แล้วถูกพาไป `https://` เอง
- [ ] พนักงานที่ไม่ใช่ผู้สร้างช่อง LINE เข้าระบบด้วย LINE ได้
- [ ] เพิ่มอุปกรณ์พร้อมรูปได้ และเปิดรูปดูได้
- [ ] วันที่และเวลาในระบบเป็นเวลาไทย
- [ ] ไฟล์สำรองเกิดขึ้นทุกวัน (ข้อ U10/W9)
- [ ] จด DATA_ENCRYPTION_KEY และ BACKUP_PASSWORD เก็บไว้นอกเครื่องแล้ว
- [ ] พิมพ์สติกเกอร์ QR ของอุปกรณ์หลังจากนี้เท่านั้น (QR ใช้โดเมนจริง)

---

## ส่วนที่ 6 การดูแลประจำ และการกู้คืนข้อมูล

### 6.1 คำสั่งที่ใช้บ่อย
| ต้องการ | Ubuntu | Windows (Command Prompt แบบผู้ดูแล) |
|---|---|---|
| ดูสถานะ | `systemctl status mrm-api mrm-web caddy` | `sc query mrm-api` (และ mrm-web, mrm-caddy) |
| ดู log ของ API | `sudo journalctl -u mrm-api -n 100` | เปิดไฟล์ `C:\mrm-data\logs\api.log` |
| เปิดใหม่ (รีสตาร์ต) | `sudo systemctl restart mrm-api mrm-web` | `C:\mrm-tools\nssm.exe restart mrm-api` แล้ว `... restart mrm-web` |
| หยุด | `sudo systemctl stop mrm-web mrm-api` | `C:\mrm-tools\nssm.exe stop mrm-web` แล้ว `... stop mrm-api` |
| เริ่ม | `sudo systemctl start mrm-api mrm-web` | `C:\mrm-tools\nssm.exe start mrm-api` แล้ว `... start mrm-web` |
| สำรองตอนนี้ | `sudo bash /opt/mrm/backup.sh` | Git Bash แบบผู้ดูแล: `bash /c/mrm-server/backup.sh` |

### 6.2 เก็บสำเนาไฟล์สำรองไว้นอก server
ไฟล์สำรองที่อยู่บน server เครื่องเดียว จะหายไปพร้อมเครื่องถ้าดิสก์เสียหรือถูกโจมตี
อย่างน้อยสัปดาห์ละครั้ง ให้คัดลอกไฟล์ในโฟลเดอร์สำรองไปเก็บที่อื่น (ฮาร์ดดิสก์ภายนอก หรือ cloud ของบริษัท)
- Ubuntu: โฟลเดอร์ `/var/backups/mrm` (ดาวน์โหลดด้วย WinSCP หรือ `scp`)
- Windows: โฟลเดอร์ `C:\mrm-data\backup`

ไฟล์สำรองเข้ารหัสไว้แล้ว แต่ **ห้ามเก็บ BACKUP_PASSWORD หรือ DATA_ENCRYPTION_KEY ไว้ที่เดียวกับไฟล์สำรอง**

### 6.3 กู้คืนข้อมูลจากไฟล์สำรอง
การกู้คืน **เขียนทับข้อมูลปัจจุบันทั้งหมด** ให้แน่ใจก่อนทำ
ต้องใช้ไฟล์ `api/.env` ชุดเดิม (มี BACKUP_PASSWORD และ DATA_ENCRYPTION_KEY ที่ตรงกับไฟล์สำรอง)
เปลี่ยน `<วันที่>` เป็นส่วนของชื่อไฟล์ที่จะกู้ เช่น `20261224-020001`

**Ubuntu**

    sudo systemctl stop mrm-web mrm-api
    sudo bash /opt/mrm/backup.sh --decrypt /var/backups/mrm/db-<วันที่>.sql.gz.gpg | gunzip | sudo mysql it_support
    sudo bash /opt/mrm/backup.sh --decrypt /var/backups/mrm/uploads-<วันที่>.tar.gz.gpg | sudo -u mrm tar -C /var/lib/mrm/uploads -xzf -
    sudo systemctl start mrm-api mrm-web

**Windows**
1. Command Prompt แบบผู้ดูแล: หยุดระบบ

       C:\mrm-tools\nssm.exe stop mrm-web
       C:\mrm-tools\nssm.exe stop mrm-api

2. Git Bash แบบผู้ดูแล: ถอดรหัสฐานข้อมูลเป็นไฟล์ชั่วคราว และกู้ไฟล์อัปโหลด

       bash /c/mrm-server/backup.sh --decrypt /c/mrm-data/backup/db-<วันที่>.sql.gz.gpg | gunzip > /c/mrm-data/restore.sql
       bash /c/mrm-server/backup.sh --decrypt /c/mrm-data/backup/uploads-<วันที่>.tar.gz.gpg | tar -C /c/mrm-data/uploads -xzf -

3. Command Prompt แบบผู้ดูแล: กู้ฐานข้อมูล ลบไฟล์ชั่วคราว (มีข้อมูลที่ไม่ได้เข้ารหัส) แล้วเปิดระบบ

       "C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe" -u root -p --default-character-set=utf8mb4 it_support < C:\mrm-data\restore.sql
       del C:\mrm-data\restore.sql
       C:\mrm-tools\nssm.exe start mrm-api
       C:\mrm-tools\nssm.exe start mrm-web

**ตรวจ:** เข้าระบบแล้วเห็นพนักงานและอุปกรณ์ครบ เบอร์โทรอ่านออก และเปิดเอกสารที่เซ็นได้

### 6.4 ย้ายไป server เครื่องใหม่
1. ทำตามส่วนที่ 3 หรือ 4 บนเครื่องใหม่ **ยกเว้นตัวช่วยตั้งค่า (ข้อ U7.1 / W5.1)**:
   แทนที่จะรันตัวช่วย ให้คัดลอก `api/.env`, `frontend/.env` และไฟล์ Caddyfile จากเครื่องเดิมมาวางที่เดิม
   (Caddyfile ของ Ubuntu อยู่ที่ `/etc/caddy/Caddyfile` ให้วางไว้ที่ `native/Caddyfile` · Windows อยู่ที่ `native\Caddyfile`)
   - ถ้าย้ายจาก Ubuntu ไป Windows หรือกลับกัน ให้แก้ค่า DB_SSL_CA, UPLOAD_DIR, BACKUP_DIR ให้เป็นที่อยู่ของเครื่องใหม่
     (ค่าของแต่ละแบบดูภาคผนวก ก.6) **ห้ามสร้าง DATA_ENCRYPTION_KEY และ BACKUP_PASSWORD ใหม่** ต้องใช้ค่าเดิม
   - เครื่องใหม่เป็น Windows: สร้างโฟลเดอร์ข้อมูลเองด้วย `mkdir C:\mrm-data\uploads C:\mrm-data\backup C:\mrm-data\logs`
2. สร้างฐานข้อมูลด้วย `native/create-db.sql`: เปิดไฟล์แล้วเปลี่ยน `เปลี่ยนรหัสผ่านนี้` ทั้ง 2 จุดเป็นค่า DB_PASSWORD ใน api/.env
   แล้วรันแทน create-db-filled.sql (ข้ามการ import 01-schema.sql ได้ เพราะไฟล์สำรองมีตารางครบ)
3. นำไฟล์สำรองล่าสุดจากเครื่องเดิมมา แล้วกู้คืนตามข้อ 6.3
4. เปลี่ยน DNS (ข้อ 1.3) ให้ชี้ไป IP ของเครื่องใหม่

### 6.5 ทดลองกู้คืน (อย่างน้อยปีละครั้ง)
ไม่เคยลองกู้ = ไม่รู้ว่าไฟล์สำรองและรหัสใช้ได้จริง ลองทำข้อ 6.4 บนเครื่องทดสอบ (ไม่ใช่ server จริง)
โดยไม่ต้องเปลี่ยน DNS แล้วตรวจว่าข้อมูลครบ

---

## ส่วนที่ 7 อัปเดตเป็นเวอร์ชันใหม่

ทำนอกเวลางาน ระหว่างอัปเดตระบบจะใช้ไม่ได้ประมาณ 5 นาที
ไฟล์ตั้งค่า (.env) ข้อมูลในฐานข้อมูล และไฟล์อัปโหลด ไม่ถูกแตะ ระบบปรับโครงสร้างฐานข้อมูลให้เองตอนเปิด
ก่อนอัปเดต เปิดภาคผนวก ก ในคู่มือ (DEPLOY.md) ของชุดใหม่ เทียบตารางกับไฟล์ .env ที่ใช้อยู่ ถ้ามีค่าใหม่ที่ต้องเพิ่ม ให้เพิ่มตามวิธีในข้อ ก.4
(คำสั่ง `rm -rf` และ `rmdir` ด้านล่างลบโฟลเดอร์ frontend.old ของการอัปเดตครั้งก่อนที่อาจค้างอยู่)

**Ubuntu** (ส่งไฟล์ชุดใหม่ไปที่ /tmp ตามข้อ U6.1 ก่อน · เปลี่ยน `<ไฟล์ชุดใหม่>` เป็นชื่อไฟล์)

    sudo bash /opt/mrm/backup.sh
    sudo systemctl stop mrm-web mrm-api
    sudo rm -rf /opt/mrm/frontend.old
    sudo mv /opt/mrm/frontend /opt/mrm/frontend.old
    sudo rm -rf /opt/mrm/api/dist /opt/mrm/api/node_modules
    sudo tar -xzf /tmp/<ไฟล์ชุดใหม่> -C /opt/mrm --strip-components=1
    sudo cp /opt/mrm/frontend.old/.env /opt/mrm/frontend/.env
    sudo chown root:mrm /opt/mrm/frontend/.env
    sudo chmod 640 /opt/mrm/frontend/.env
    sudo mkdir -p /opt/mrm/frontend/.next/cache
    sudo chown -R mrm:mrm /opt/mrm/frontend/.next/cache
    sudo chmod 700 /opt/mrm/backup.sh
    sudo cp /opt/mrm/native/mrm-api.service /opt/mrm/native/mrm-web.service /etc/systemd/system/
    sudo systemctl daemon-reload
    sudo systemctl start mrm-api mrm-web

**Windows** (คัดลอกไฟล์ชุดใหม่ไปที่ `C:\` ก่อน · Command Prompt แบบผู้ดูแล)
1. สำรองข้อมูลก่อน: Git Bash แบบผู้ดูแล `bash /c/mrm-server/backup.sh`
2. อัปเดต

       C:\mrm-tools\nssm.exe stop mrm-web
       C:\mrm-tools\nssm.exe stop mrm-api
       cd /d C:\mrm-server
       if exist frontend.old rmdir /s /q frontend.old
       move frontend frontend.old
       rmdir /s /q api\dist api\node_modules
       C:\Windows\System32\tar.exe -xzf C:\<ไฟล์ชุดใหม่> -C C:\mrm-server --strip-components=1
       copy frontend.old\.env frontend\.env
       C:\mrm-tools\nssm.exe start mrm-api
       C:\mrm-tools\nssm.exe start mrm-web

**ตรวจ (ทั้งสองแบบ):** รอ 15 วินาที แล้วเปิด `https://<โดเมน>/api/health` ต้องได้ `{"status":"ok","db":"up"}`
และเปิดไฟล์ DEPLOY.md ฉบับใหม่ ดูเลขเวอร์ชันบรรทัดบนสุดว่าเป็นเวอร์ชันที่ตั้งใจจะขึ้น
เมื่อใช้งานได้ปกติแล้ว ลบโฟลเดอร์เดิม (Ubuntu: `sudo rm -rf /opt/mrm/frontend.old` · Windows: `rmdir /s /q C:\mrm-server\frontend.old`)

ถ้าเปิดไม่ขึ้น: ดู log (ข้อ 6.1) และส่วนที่ 8
ถ้าแก้ไม่ได้และต้องย้อนกลับเวอร์ชันเดิม: ติดตั้งไฟล์ชุดเดิมด้วยขั้นตอนเดียวกัน แล้วกู้คืนไฟล์สำรองที่ทำก่อนอัปเดต (ข้อ 6.3)

---

## ส่วนที่ 8 แก้ปัญหา

ดู log ก่อนทุกครั้ง (ข้อ 6.1) ข้อความ error ส่วนใหญ่บอกสาเหตุไว้แล้ว

### เปิดเว็บไม่ได้ / HTTPS
| อาการ | สาเหตุและวิธีแก้ |
|---|---|
| เปิด `https://<โดเมน>` แล้วหมดเวลา (timeout) | 1) `nslookup <โดเมน>` ต้องได้ IP ของ server (ข้อ 1.3) 2) firewall ต้องเปิด 80 และ 443 (ข้อ U2/W3) 3) server ในบริษัท: เราเตอร์ต้อง port forward 80 และ 443 มาที่ server |
| ขึ้นว่าการเชื่อมต่อไม่ปลอดภัย / ใบรับรองผิด | Caddy ขอใบรับรองไม่สำเร็จ ส่วนใหญ่เพราะ DNS ยังไม่ชี้มา หรือพอร์ต 80 เข้าไม่ถึงจากอินเทอร์เน็ต แก้แล้วรีสตาร์ต Caddy (Ubuntu: `sudo systemctl restart caddy` · Windows: `C:\mrm-tools\nssm.exe restart mrm-caddy`) ดูรายละเอียดใน log ของ Caddy (Ubuntu: `sudo journalctl -u caddy -n 50` · Windows: `C:\mrm-data\logs\caddy.log`) |
| ขึ้น 502 Bad Gateway | หน้าเว็บ (mrm-web) ไม่ทำงาน เปิดใหม่ตามข้อ 6.1 แล้วดู log |
| `/api/health` ได้ `"db":"down"` | MySQL ไม่ทำงาน (Ubuntu: `sudo systemctl start mysql` · Windows: `net start MySQL84`) |

### API เปิดไม่ขึ้น (ดูข้อความใน log)
| ข้อความ | วิธีแก้ |
|---|---|
| `ENOENT` และชื่อไฟล์ `ca.pem` | ไม่พบใบรับรองของ MySQL ดูหัวข้อ ca.pem ด้านล่าง |
| `Access denied for user 'it_support'` | รหัสผ่าน DB ใน api/.env ไม่ตรงกับที่สร้างในฐานข้อมูล ตรวจว่ารัน create-db-filled.sql ที่สร้างพร้อม api/.env ชุดนี้ |
| `ECONNREFUSED` และ `3306` | MySQL ไม่ทำงาน เปิดตามตารางด้านบน |
| `ต้องตั้ง DATA_ENCRYPTION_KEY` | api/.env ไม่มีบรรทัด DATA_ENCRYPTION_KEY หรือบริการอ่านไฟล์ไม่ได้ ตรวจที่อยู่ไฟล์และสิทธิ์ (ข้อ U7.3 / W5.3) |
| `มีข้อมูลที่เข้ารหัสด้วยกุญแจ ... แต่ไม่ได้ตั้งกุญแจนี้` | DATA_ENCRYPTION_KEY ใน api/.env ไม่ใช่ตัวที่ใช้เข้ารหัสข้อมูลเดิม ใส่กุญแจเดิมที่จดไว้ (ห้ามสร้างกุญแจใหม่ทับ) |
| `EADDRINUSE` | มีโปรแกรมอื่นใช้พอร์ต 3000 หรือ 4000 อยู่ หรือเปิดระบบซ้อน 2 ตัว (เช่น ลืมกด Ctrl+C ในข้อ U8/W6) |

### หัวข้อ ca.pem (ใบรับรองของ MySQL)
MySQL สร้างไฟล์ ca.pem ให้เองตอนติดตั้ง ใช้เข้ารหัสการเชื่อมต่อระหว่าง API กับฐานข้อมูล
- Ubuntu: ตรวจด้วย `sudo ls /var/lib/mysql/ca.pem` ถ้ามี ให้ทำข้อ U7.3 บรรทัดที่ 2 และ 3 ใหม่
- Windows: เปิด `C:\ProgramData\MySQL` ดูชื่อโฟลเดอร์ `MySQL Server 8.x` และไฟล์ `Data\ca.pem`
  แล้วแก้บรรทัด `DB_SSL_CA=` ใน `C:\mrm-server\api\.env` ให้ตรง (ใช้ / แทน \\ เช่น `C:/ProgramData/MySQL/MySQL Server 8.4/Data/ca.pem`)
- ถ้าไม่มีไฟล์จริง ๆ (ฐานข้อมูลอยู่เครื่องเดียวกันเท่านั้น): ลบบรรทัด `DB_SSL_CA=...` แล้วเพิ่มบรรทัด `DB_ALLOW_PUBLIC_KEY=true`

### การเข้าระบบด้วย LINE
| อาการ | วิธีแก้ |
|---|---|
| หน้า LINE ขึ้น `400 Bad Request` หรือ `Invalid redirect_uri` | Callback URL ในข้อ 2.6 ไม่ตรงกับ `https://<โดเมน>/api/auth/line/callback` ทุกตัวอักษร |
| คุณเข้าได้ แต่พนักงานคนอื่นเข้าไม่ได้ | ช่อง LINE ยังเป็น Developing ทำข้อ 5.5 |
| เข้า LINE ได้ แต่ผูกบัญชีไม่ได้ | รหัสพนักงานหรือเบอร์โทรไม่ตรงกับที่ IT บันทึกไว้ในระบบ ให้ IT ตรวจข้อมูลพนักงานคนนั้น |

### อื่น ๆ
| อาการ | วิธีแก้ |
|---|---|
| เวลาในระบบคลาดไป 7 ชั่วโมง | ตั้งเวลา MySQL ไม่สำเร็จ ทำข้อ U4/W2 ใหม่ แล้วเปิด API ใหม่ |
| อัปโหลดรูปหรือเอกสารไม่ได้ | Ubuntu: ตรวจสิทธิ์ `sudo chown -R mrm:mrm /var/lib/mrm/uploads` · ไฟล์ใหญ่เกินกำหนดของระบบ |
| สำรองข้อมูลขึ้น `ไม่พบโปรแกรม mysqldump` | Windows: ตรวจว่า MySQL ติดตั้งที่ `C:\Program Files\MySQL\MySQL Server 8.x` |
| สำรองข้อมูลขึ้น `Access denied` (Windows) | ต้องเปิด Git Bash แบบ Run as administrator |
| หน้า /setup ขึ้นว่ารหัสติดตั้งไม่ถูกต้อง | คัดลอก SETUP_CODE ใหม่ ระวังช่องว่างหัวท้าย (ถ้ามี IT ในระบบแล้ว หน้านี้ปิดเอง เป็นเรื่องปกติ) |

---

## ส่วนที่ 9 ข้อห้ามด้านความปลอดภัย
- ห้ามส่งไฟล์ `api/.env` ให้ใคร ห้ามอัปโหลดขึ้นแชท อีเมล หรือ cloud ที่ไม่ได้เข้ารหัส
- ห้ามเปิดพอร์ต 3000, 4000 และ 3306 ออกนอกเครื่อง เปิดเฉพาะ 80, 443 (และ SSH ของ Ubuntu)
- ห้ามเพิ่ม `AUTH_ENABLED=false` หรือ `DEV_LOGIN` ใน api/.env (ทำให้ใครก็เข้าระบบได้โดยไม่ต้อง log in)
- ห้ามนำข้อมูลจากเครื่องพัฒนาหรือข้อมูลตัวอย่างขึ้น server จริง
- ห้ามให้โปรแกรมใช้ user root ของ MySQL (ตัวช่วยตั้งค่าสร้าง user `it_support` ที่มีสิทธิ์จำกัดให้แล้ว)
- ไฟล์มีข้อมูลพนักงานและลายเซ็น: เปิดการเข้ารหัสดิสก์ของ server (Windows: BitLocker · server เช่า: ตามที่ผู้ให้บริการมี)
- อัปเดตระบบปฏิบัติการสม่ำเสมอ (Ubuntu: `sudo apt update && sudo apt upgrade -y` เดือนละครั้ง · Windows: Windows Update)
- สงสัยว่ารหัสลับรั่ว: เปลี่ยนตามภาคผนวก ก.5 (LINE secret ข้อ ก.5.2 · รหัสฐานข้อมูล ข้อ ก.5.4 · กุญแจเข้ารหัส ข้อ ก.5.5)

---

## ภาคผนวก ก ไฟล์ .env ทุกไฟล์ที่ใช้ตอนใช้งานจริง

ระบบใช้ไฟล์ .env **2 ไฟล์** เท่านั้น ไม่มีไฟล์อื่นที่ต้องสร้าง

| ไฟล์ | ของโปรแกรม | Ubuntu | Windows | มีรหัสลับ |
|---|---|---|---|---|
| `api/.env` | API (และ backup.sh อ่านค่าสำรองข้อมูลจากไฟล์นี้) | `/opt/mrm/api/.env` | `C:\mrm-server\api\.env` | มี ห้ามส่งให้ใคร |
| `frontend/.env` | หน้าเว็บ | `/opt/mrm/frontend/.env` | `C:\mrm-server\frontend\.env` | ไม่มี |

- **ใครสร้าง:** ตัวช่วยตั้งค่า (ข้อ U7.1 / W5.1) สร้างให้ทั้ง 2 ไฟล์ พร้อมค่าที่ถูกต้องทุกบรรทัด
  ติดตั้งตามคู่มือ **ไม่ต้องแก้ไฟล์เอง** ยกเว้นลบ SETUP_CODE ในข้อ 5.2
- ไฟล์ `.env.example` ในโฟลเดอร์ api และ frontend เป็นแค่ตัวอย่าง โปรแกรมไม่อ่าน ไม่ต้องแก้
- ภาคผนวกนี้ใช้เมื่อ: อยากรู้ว่าแต่ละค่าคืออะไร · ต้องเปลี่ยนค่าภายหลัง (ข้อ ก.5) · ต้องสร้างไฟล์เองโดยไม่ใช้ตัวช่วย (ข้อ ก.6)

### ก.1 กติกาการเขียนไฟล์ .env
- 1 บรรทัด = 1 ค่า เขียนแบบ `ชื่อ=ค่า` เช่น `BACKUP_KEEP_DAYS=30`
- **ห้ามมีช่องว่าง** หน้าชื่อ รอบเครื่องหมาย `=` และท้ายค่า (`BACKUP_KEEP_DAYS = 30` ผิด)
- ไม่ต้องใส่เครื่องหมายคำพูดครอบค่า
- ชื่อต้องเป็นตัวพิมพ์ใหญ่ตรงตามตารางทุกตัวอักษร **ถ้าพิมพ์ชื่อผิด โปรแกรมจะไม่เตือน** แต่จะใช้ค่าเริ่มต้นแทนเงียบ ๆ
- บรรทัดที่ขึ้นต้นด้วย `#` คือหมายเหตุ โปรแกรมไม่อ่าน · ห้ามเขียนหมายเหตุต่อท้ายค่าในบรรทัดเดียวกัน
- ถ้ามีชื่อเดียวกัน 2 บรรทัด ให้ลบบรรทัดหนึ่งออก (อย่าให้ซ้ำ)
- ที่อยู่ไฟล์ของ Windows ใช้ `/` แทน `\` เช่น `C:/mrm-data/uploads`
- **แก้ไฟล์แล้วต้องเปิดโปรแกรมนั้นใหม่** ค่าใหม่จึงมีผล (ข้อ ก.4) ยกเว้นค่าที่ขึ้นต้นด้วย `BACKUP_` มีผลตอนสำรองครั้งถัดไปเลย

### ก.2 ค่าใน api/.env
คอลัมน์ "แก้ได้ไหม": **ห้ามแก้** = ต้องเป็นค่าตามตารางเท่านั้น · **แก้ได้** = เปลี่ยนได้ตามความต้องการ · **เมื่อจำเป็น** = เปลี่ยนตามวิธีในข้อ ก.5

**ค่าพื้นฐานของโปรแกรม**

| ชื่อ | ความหมาย | ค่าที่ตัวช่วยใส่ | แก้ได้ไหม | ถ้าค่าผิดจะเกิดอะไร |
|---|---|---|---|---|
| `NODE_ENV` | โหมดทำงาน | `production` | ห้ามแก้ | ค่าอื่นจะปิดระบบป้องกันหลายอย่าง (cookie แบบปลอดภัย การจำกัดการลองรหัส) |
| `TZ` | เขตเวลาของ log | `Asia/Bangkok` | ห้ามแก้ | เวลาใน log คลาด (วันที่ในระบบใช้เวลาไทยเสมอ ไม่ขึ้นกับค่านี้) |
| `HOST` | API รับการเชื่อมต่อจากที่ไหน | `127.0.0.1` (เฉพาะในเครื่อง) | ห้ามแก้ | ถ้าว่างหรือเป็น 0.0.0.0 เครื่องอื่นในเครือข่ายจะเรียก API ตรงได้โดยไม่ผ่าน HTTPS |
| `PORT` | พอร์ตของ API | `4000` | ห้ามแก้ | หน้าเว็บถูก build ให้เรียกพอร์ต 4000 ถ้าเปลี่ยน หน้าเว็บจะติดต่อ API ไม่ได้ |

**ฐานข้อมูล**

| ชื่อ | ความหมาย | ค่าที่ตัวช่วยใส่ | แก้ได้ไหม | ถ้าค่าผิดจะเกิดอะไร |
|---|---|---|---|---|
| `DB_HOST` | เครื่องที่มี MySQL | `127.0.0.1` | ห้ามแก้ | API เปิดไม่ขึ้น (`ECONNREFUSED`) |
| `DB_PORT` | พอร์ตของ MySQL | `3306` | ห้ามแก้ (ยกเว้นตั้ง MySQL เป็นพอร์ตอื่น) | API เปิดไม่ขึ้น (`ECONNREFUSED`) |
| `DB_NAME` | ชื่อฐานข้อมูล | `it_support` | ห้ามแก้ | API เปิดไม่ขึ้น |
| `DB_USER` | user ของฐานข้อมูล | `it_support` | ห้ามแก้ | `Access denied` |
| `DB_PASSWORD` | รหัสผ่านของ user นั้น (สุ่ม 48 ตัว) | สุ่มให้ | เมื่อจำเป็น (ก.5.4) | `Access denied` ต้องตรงกับในฐานข้อมูลเสมอ |
| `DB_SSL_CA` | ไฟล์ใบรับรองของ MySQL ใช้เข้ารหัสการเชื่อมต่อ API กับฐานข้อมูล | Ubuntu `/etc/mrm/mysql-ca.pem` · Windows `C:/ProgramData/MySQL/MySQL Server 8.4/Data/ca.pem` | เมื่อจำเป็น (ส่วนที่ 8 หัวข้อ ca.pem) | API เปิดไม่ขึ้น (`ENOENT`) |
| `DB_ALLOW_PUBLIC_KEY` | ใช้แทน DB_SSL_CA เมื่อไม่มีไฟล์ ca.pem จริง ๆ | ไม่ใส่ | ใส่ `true` เฉพาะกรณีในส่วนที่ 8 | ถ้าไม่มีทั้ง 2 ค่า API ต่อฐานข้อมูลไม่ได้ |

**การเข้าระบบ**

| ชื่อ | ความหมาย | ค่าที่ตัวช่วยใส่ | แก้ได้ไหม | ถ้าค่าผิดจะเกิดอะไร |
|---|---|---|---|---|
| `CORS_ORIGIN` | ที่อยู่เว็บของระบบ | `https://<โดเมน>` | เมื่อเปลี่ยนโดเมน (ก.5.1) | ใช้งานปกติไม่เห็นผล แต่ต้องตั้งให้ตรงโดเมนเสมอ |
| `LINE_CHANNEL_ID` | Channel ID ของช่อง LINE Login (ข้อ 2.5) | ที่คุณกรอก | เมื่อเปลี่ยนช่อง LINE | กดเข้าด้วย LINE แล้ว LINE ขึ้น error |
| `LINE_CHANNEL_SECRET` | Channel secret (ข้อ 2.5) เป็นรหัสลับ | ที่คุณกรอก | เมื่อออก secret ใหม่ (ก.5.2) | เข้า LINE ได้ แต่กลับมาที่ระบบแล้วเข้าไม่สำเร็จ |
| `LINE_CALLBACK_URL` | ที่อยู่ที่ LINE ส่งผู้ใช้กลับมา | `https://<โดเมน>/api/auth/line/callback` | เมื่อเปลี่ยนโดเมน (ก.5.1) | LINE ขึ้น `Invalid redirect_uri` ต้องตรงกับ Callback URL ในข้อ 2.6 ทุกตัวอักษร |

ถ้าขาดค่าใดค่าหนึ่งใน 3 ค่าที่ขึ้นต้นด้วย `LINE_` ปุ่มเข้าด้วย LINE จะใช้ไม่ได้ทั้งระบบ

**การเข้ารหัสข้อมูลและการตั้งค่าครั้งแรก**

| ชื่อ | ความหมาย | ค่าที่ตัวช่วยใส่ | แก้ได้ไหม | ถ้าค่าผิดจะเกิดอะไร |
|---|---|---|---|---|
| `DATA_ENCRYPTION_KEY` | กุญแจเข้ารหัสเบอร์โทร TeamViewer หมายเหตุ และเอกสารที่เซ็น (สุ่ม 32 ไบต์ เขียนแบบ base64 ยาว 44 ตัว) | สุ่มให้ | **ห้ามแก้** ยกเว้นเปลี่ยนกุญแจตามข้อ ก.5.5 | ไม่มีค่า: API เปิดไม่ขึ้น · ใส่กุญแจผิด: API เปิดไม่ขึ้นและแจ้งว่าไม่มีกุญแจที่ใช้เข้ารหัสข้อมูลเดิม · **กุญแจหาย = ข้อมูลส่วนนี้อ่านไม่ได้ตลอดไป** |
| `DATA_ENCRYPTION_OLD_KEYS` | กุญแจเก่า ใช้ตอนเปลี่ยนกุญแจ ใส่หลายตัวได้ คั่นด้วย `,` | เป็นบรรทัดหมายเหตุ (มี `#` นำหน้า) | เมื่อเปลี่ยนกุญแจ (ก.5.5) | ใส่ค่าที่ไม่ใช่กุญแจ: API เปิดไม่ขึ้น |
| `SETUP_CODE` | รหัสสร้างพนักงาน IT คนแรกที่หน้า /setup (ยาวอย่างน้อย 12 ตัว) | สุ่มให้ | **ลบทิ้ง** หลังข้อ 5.1 (ข้อ 5.2) | ใช้ได้เฉพาะตอนที่ยังไม่มี IT ในระบบ มี IT แล้วหน้า /setup ปิดเอง |

**ไฟล์และการเก็บข้อมูล**

| ชื่อ | ความหมาย | ค่าที่ตัวช่วยใส่ | แก้ได้ไหม | ถ้าค่าผิดจะเกิดอะไร |
|---|---|---|---|---|
| `UPLOAD_DIR` | โฟลเดอร์เก็บรูปและเอกสารที่อัปโหลด | Ubuntu `/var/lib/mrm/uploads` · Windows `C:/mrm-data/uploads` | ไม่ควรแก้ (Ubuntu: บริการได้สิทธิ์เขียนเฉพาะโฟลเดอร์นี้) | อัปโหลดไม่ได้ หรือรูปเดิมหาย (ไฟล์ยังอยู่ที่โฟลเดอร์เดิม) |
| `BACKUP_PASSWORD` | รหัสเข้ารหัสไฟล์สำรอง (อย่างน้อย 16 ตัว) | สุ่มให้ | ไม่ควรแก้ (ถ้าแก้ ไฟล์สำรองเก่ายังต้องใช้รหัสเดิมเปิด จดรหัสเดิมเก็บไว้) | สั้นกว่า 16 ตัว: สำรองไม่ทำงาน · **รหัสหาย = เปิดไฟล์สำรองไม่ได้** |
| `BACKUP_DIR` | โฟลเดอร์เก็บไฟล์สำรอง | Ubuntu `/var/backups/mrm` · Windows `C:/mrm-data/backup` | แก้ได้ (ก.5.3) | ไฟล์สำรองไปอยู่ที่อื่น |
| `BACKUP_KEEP_DAYS` | เก็บไฟล์สำรองกี่วัน เก่ากว่านี้ลบเอง | `30` | แก้ได้ (ก.5.3) · `0` = ไม่ลบเลย | ถ้าไม่ลบเลย ดิสก์จะเต็มในที่สุด |
| `ACTIVITY_LOG_RETENTION_DAYS` | เก็บประวัติการใช้งานในระบบกี่วัน เก่ากว่านี้ลบเอง (ลบทุก 24 ชั่วโมง) | `365` | แก้ได้ | ค่าที่ไม่ใช่ตัวเลข หรือน้อยกว่า 1 จะใช้ 365 แทน |

**ค่าที่ห้ามเพิ่มลงใน api/.env** (ตัวช่วยไม่ได้ใส่ และไม่ต้องใส่)

| ชื่อ | เหตุผล |
|---|---|
| `AUTH_ENABLED`, `DEV_LOGIN` | ใส่ `AUTH_ENABLED=false` หรือ `DEV_LOGIN=true` จะทำให้เข้าระบบได้โดยไม่ต้อง log in |
| `COOKIE_SECURE`, `RATE_LIMIT_ENABLED` | ระบบเปิดให้เองในโหมด production ใส่ `false` = ปิดการป้องกัน |
| `DB_SSL` | ใช้กับฐานข้อมูลบน cloud เท่านั้น (คู่มือนี้ใช้ DB_SSL_CA แทน) |
| `TLS_CERT_FILE`, `TLS_KEY_FILE` | ให้ API ทำ HTTPS เอง คู่มือนี้ให้ Caddy ทำแทน ใส่แล้วหน้าเว็บจะติดต่อ API ไม่ได้ |
| `APP_URL` | ไม่ต้องใช้เมื่อหน้าเว็บกับ API อยู่โดเมนเดียวกันตามคู่มือนี้ |

### ก.3 ค่าใน frontend/.env

| ชื่อ | ความหมาย | ค่าที่ตัวช่วยใส่ | แก้ได้ไหม | ถ้าค่าผิดจะเกิดอะไร |
|---|---|---|---|---|
| `NODE_ENV` | โหมดทำงาน | `production` | ห้ามแก้ | หน้าเว็บทำงานผิดปกติ |
| `NEXT_TELEMETRY_DISABLED` | ไม่ส่งสถิติการใช้งานของโปรแกรมออกไปภายนอก | `1` | ห้ามแก้ | - |
| `API_URL` | ที่อยู่ของ API ในเครื่อง | `{{API_URL}}` | **ห้ามแก้** ค่านี้ถูกฝังไว้ตอน build ด้วย ถ้าแก้ที่นี่ หน้าเว็บบางส่วนจะเรียกที่อยู่ใหม่ แต่บางส่วนยังเรียกที่อยู่เดิม | หน้าเว็บโหลดข้อมูลไม่ได้ |
| `HOSTNAME` | หน้าเว็บรับการเชื่อมต่อจากที่ไหน | `127.0.0.1` | ห้ามแก้ (Ubuntu: บริการ mrm-web บังคับค่านี้ไว้แล้ว แก้ในไฟล์ก็ไม่มีผล) | ถ้าเป็น 0.0.0.0 เครื่องอื่นเข้าหน้าเว็บแบบไม่มี HTTPS ได้ |
| `PORT` | พอร์ตของหน้าเว็บ | `3000` | ห้ามแก้ | Caddy ส่งต่อไปที่ 3000 ถ้าเปลี่ยน จะขึ้น 502 Bad Gateway |
| `PUBLIC_URL` | ที่อยู่เว็บจริงของระบบ ใช้สร้าง QR บนสติกเกอร์อุปกรณ์ | `https://<โดเมน>` | เมื่อเปลี่ยนโดเมน (ก.5.1) | QR ที่พิมพ์จะพาไปที่อยู่ผิด (ถ้าไม่ใส่ QR จะใช้ที่อยู่ที่เปิดหน้าเว็บอยู่ตอนพิมพ์) |

### ก.4 วิธีแก้ไฟล์ .env และเปิดโปรแกรมใหม่
**Ubuntu**
1. เปิดไฟล์ (เลือกไฟล์ที่จะแก้)

       sudo nano /opt/mrm/api/.env
       sudo nano /opt/mrm/frontend/.env

2. ใช้ลูกศรเลื่อนไปที่บรรทัด แก้ค่า (ลบด้วย Backspace แล้วพิมพ์ หรือวางด้วย Ctrl+Shift+V)
3. บันทึก: กด **Ctrl+O** แล้ว Enter · ออก: กด **Ctrl+X**
4. เปิดโปรแกรมใหม่: แก้ api/.env ใช้ `sudo systemctl restart mrm-api` · แก้ frontend/.env ใช้ `sudo systemctl restart mrm-web`

**Windows**
1. เปิด Command Prompt แบบผู้ดูแล แล้วเปิดไฟล์ด้วย Notepad (เลือกไฟล์ที่จะแก้)

       notepad C:\mrm-server\api\.env
       notepad C:\mrm-server\frontend\.env

2. แก้ค่า แล้วกด **Ctrl+S** และปิด Notepad
3. เปิดโปรแกรมใหม่: แก้ api/.env ใช้ `C:\mrm-tools\nssm.exe restart mrm-api` · แก้ frontend/.env ใช้ `C:\mrm-tools\nssm.exe restart mrm-web`

**ตรวจ (ทั้งสองแบบ):** รอ 10 วินาที แล้วเปิด `https://<โดเมน>/api/health` ต้องได้ `{"status":"ok","db":"up"}`
ถ้าไม่ได้ ดู log (ข้อ 6.1) ส่วนใหญ่เกิดจากพิมพ์ค่าผิด หรือมีช่องว่างเกิน
**ทุกครั้งที่แก้ api/.env ให้จดค่าใหม่ที่เป็นรหัสลับเก็บไว้นอกเครื่องด้วย** (ข้อ 1.4)

### ก.5 งานที่ต้องแก้ไฟล์ .env
**ก.5.1 เปลี่ยนโดเมนของระบบ** (เช่น จาก it.example.com เป็น assets.example.com)
1. ตั้ง DNS ของโดเมนใหม่ให้ชี้มาที่ server (ข้อ 1.3) แล้วตรวจด้วย `nslookup` ให้ได้ IP ของ server
2. ช่อง LINE Login (ข้อ 2.6): เปลี่ยน Callback URL เป็น `https://<โดเมนใหม่>/api/auth/line/callback`
3. api/.env: แก้ `CORS_ORIGIN=https://<โดเมนใหม่>` และ `LINE_CALLBACK_URL=https://<โดเมนใหม่>/api/auth/line/callback`
4. frontend/.env: แก้ `PUBLIC_URL=https://<โดเมนใหม่>`
5. ไฟล์ Caddyfile: แก้ชื่อโดเมนบรรทัดแรก (บรรทัดที่ลงท้ายด้วย `{`) เป็นโดเมนใหม่
   - Ubuntu: `sudo nano /etc/caddy/Caddyfile` แล้ว `sudo systemctl reload caddy`
   - Windows: `notepad C:\mrm-server\native\Caddyfile` แล้ว `C:\mrm-tools\nssm.exe restart mrm-caddy`
6. เปิดโปรแกรมใหม่ทั้ง API และหน้าเว็บ (ข้อ 6.1)
7. **ตรวจ:** `https://<โดเมนใหม่>/api/health` ได้ `{"status":"ok","db":"up"}` และเข้าระบบด้วย LINE ได้
8. สติกเกอร์ QR ที่พิมพ์ไปแล้วยังชี้โดเมนเดิม ต้องพิมพ์ใหม่ (หรือคงโดเมนเดิมไว้ให้ใช้ได้ต่อ)

**ก.5.2 ออก LINE Channel secret ใหม่** (เช่น สงสัยว่า secret รั่ว)
1. ที่ https://developers.line.biz/console/ เปิดช่อง LINE Login > แท็บ Basic settings > ช่อง Channel secret กด **Issue** แล้วคัดลอกค่าใหม่
2. api/.env: แก้ `LINE_CHANNEL_SECRET=<ค่าใหม่>` แล้วเปิด API ใหม่
3. **ตรวจ:** ออกจากระบบแล้วเข้าด้วย LINE ใหม่ได้

**ก.5.3 เปลี่ยนจำนวนวันที่เก็บไฟล์สำรอง หรือที่เก็บไฟล์สำรอง**
1. api/.env: แก้ `BACKUP_KEEP_DAYS=<จำนวนวัน>` และ/หรือ `BACKUP_DIR=<โฟลเดอร์ใหม่>` (ไม่ต้องเปิดโปรแกรมใหม่)
2. ถ้าเปลี่ยนโฟลเดอร์ Ubuntu: `sudo mkdir -p <โฟลเดอร์ใหม่>` และ `sudo chmod 700 <โฟลเดอร์ใหม่>`
   แล้วย้ายไฟล์สำรองเดิมไปด้วย (สคริปต์ลบไฟล์เก่าเฉพาะในโฟลเดอร์ที่ตั้งไว้)
3. **ตรวจ:** สำรองด้วยมือ 1 ครั้ง (ข้อ 6.1) ต้องเห็นที่อยู่ไฟล์ใหม่และ `สำรองเสร็จ`

**ก.5.4 เปลี่ยนรหัสผ่านฐานข้อมูล (DB_PASSWORD)**
1. สร้างรหัสใหม่ (Ubuntu: Terminal · Windows: Command Prompt)

       node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"

2. เปลี่ยนรหัสในฐานข้อมูล (เปลี่ยน `<รหัสใหม่>` ทั้ง 2 จุด)
   - Ubuntu

         sudo mysql -e "ALTER USER 'it_support'@'localhost' IDENTIFIED BY '<รหัสใหม่>'; ALTER USER 'it_support'@'127.0.0.1' IDENTIFIED BY '<รหัสใหม่>';"

   - Windows (ใส่รหัส root ของ MySQL เมื่อถาม)

         "C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe" -u root -p -e "ALTER USER 'it_support'@'localhost' IDENTIFIED BY '<รหัสใหม่>'; ALTER USER 'it_support'@'127.0.0.1' IDENTIFIED BY '<รหัสใหม่>';"

3. api/.env: แก้ `DB_PASSWORD=<รหัสใหม่>` แล้วเปิด API ใหม่ทันที
4. **ตรวจ:** `/api/health` ได้ `"db":"up"` และสำรองด้วยมือได้ (สคริปต์สำรองใช้รหัสนี้ด้วย)

**ก.5.5 เปลี่ยนกุญแจเข้ารหัสข้อมูล (DATA_ENCRYPTION_KEY)** ทำเมื่อสงสัยว่ากุญแจรั่วเท่านั้น
1. สำรองข้อมูลก่อน (ข้อ 6.1)
2. สร้างกุญแจใหม่

       node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"

3. api/.env: แก้ 2 บรรทัดนี้ (ลบ `#` หน้าบรรทัด OLD_KEYS ออกด้วย)

       DATA_ENCRYPTION_KEY=<กุญแจใหม่>
       DATA_ENCRYPTION_OLD_KEYS=<กุญแจเดิม>

   ถ้าเคยเปลี่ยนมาก่อนแล้ว ให้ต่อท้ายกุญแจเดิมด้วย `,` เช่น `DATA_ENCRYPTION_OLD_KEYS=<กุญแจเดิม>,<กุญแจเก่ากว่า>`
4. เปิด API ใหม่ API จะเข้ารหัสข้อมูลเดิมใหม่ด้วยกุญแจใหม่ให้เอง
5. **ตรวจ:** เบอร์โทรพนักงานอ่านออก และเปิดเอกสารที่เซ็นได้
6. จดกุญแจใหม่เก็บนอกเครื่อง **และเก็บกุญแจเดิมไว้ด้วย** เพราะไฟล์สำรองที่ทำก่อนเปลี่ยนกุญแจยังต้องใช้กุญแจเดิม
   (ถ้าจะกู้ไฟล์สำรองเก่า ต้องมีกุญแจเดิมอยู่ในบรรทัด OLD_KEYS)

**ก.5.6 สร้างรหัสติดตั้งใหม่** (ใช้เมื่อยังสร้าง IT คนแรกไม่สำเร็จ และลบ SETUP_CODE ไปแล้ว)
1. สร้างรหัส: `node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"`
2. api/.env: เพิ่มบรรทัด `SETUP_CODE=<รหัส>` แล้วเปิด API ใหม่ ทำข้อ 5.1 แล้วลบบรรทัดนี้อีกครั้ง

### ก.6 สร้างไฟล์ .env เองโดยไม่ใช้ตัวช่วย
ใช้เมื่อรันตัวช่วยไม่ได้ ปกติไม่ต้องทำ (ย้ายเครื่องให้คัดลอกไฟล์เดิมตามข้อ 6.4 แทน ห้ามสร้างใหม่)

**1) สร้างรหัสลับ 4 ค่า** รันทีละบรรทัด แล้วจดผลแต่ละบรรทัดไว้

    node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
    node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
    node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"
    node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"

ผลบรรทัดที่ 1 = DB_PASSWORD · 2 = DATA_ENCRYPTION_KEY · 3 = SETUP_CODE · 4 = BACKUP_PASSWORD

**2) สร้าง api/.env**
- Ubuntu: `sudo nano /opt/mrm/api/.env` วางข้อความด้านล่าง แก้ค่าในวงเล็บแหลม แล้วบันทึก
- Windows: `notepad C:\mrm-server\api\.env` (Notepad ถามว่าจะสร้างไฟล์ใหม่ไหม ตอบ Yes) วางข้อความ แก้ค่า แล้วบันทึก

ข้อความสำหรับ **Ubuntu**

    # ค่าของ API
    NODE_ENV=production
    TZ=Asia/Bangkok
    HOST=127.0.0.1
    PORT=4000
    DB_HOST=127.0.0.1
    DB_PORT=3306
    DB_NAME=it_support
    DB_USER=it_support
    DB_PASSWORD=<ผลบรรทัดที่ 1>
    DB_SSL_CA=/etc/mrm/mysql-ca.pem
    CORS_ORIGIN=https://<โดเมน>
    LINE_CHANNEL_ID=<Channel ID>
    LINE_CHANNEL_SECRET=<Channel secret>
    LINE_CALLBACK_URL=https://<โดเมน>/api/auth/line/callback
    DATA_ENCRYPTION_KEY=<ผลบรรทัดที่ 2>
    # DATA_ENCRYPTION_OLD_KEYS=
    SETUP_CODE=<ผลบรรทัดที่ 3>
    UPLOAD_DIR=/var/lib/mrm/uploads
    BACKUP_PASSWORD=<ผลบรรทัดที่ 4>
    BACKUP_DIR=/var/backups/mrm
    BACKUP_KEEP_DAYS=30
    ACTIVITY_LOG_RETENTION_DAYS=365

ข้อความสำหรับ **Windows** เหมือนของ Ubuntu ทุกบรรทัด ยกเว้น 3 บรรทัดนี้

    DB_SSL_CA=C:/ProgramData/MySQL/MySQL Server 8.4/Data/ca.pem
    UPLOAD_DIR=C:/mrm-data/uploads
    BACKUP_DIR=C:/mrm-data/backup

และ Windows ต้องสร้างโฟลเดอร์ข้อมูลเอง

    mkdir C:\mrm-data\uploads C:\mrm-data\backup C:\mrm-data\logs

**3) สร้าง frontend/.env** (Ubuntu: `sudo nano /opt/mrm/frontend/.env` · Windows: `notepad C:\mrm-server\frontend\.env`)

    # ค่าของหน้าเว็บ
    NODE_ENV=production
    NEXT_TELEMETRY_DISABLED=1
    API_URL={{API_URL}}
    HOSTNAME=127.0.0.1
    PORT=3000
    PUBLIC_URL=https://<โดเมน>

**4) สร้างไฟล์อื่นที่ตัวช่วยเคยสร้างให้**
- คำสั่งสร้างฐานข้อมูล: เปิด `native/create-db.sql` แก้ `เปลี่ยนรหัสผ่านนี้` ทั้ง 2 จุดเป็น DB_PASSWORD
  แล้วบันทึกเป็นชื่อ `native/create-db-filled.sql` ทำข้อ U7.2 / W5.2 ต่อได้เลย
- ไฟล์ Caddyfile
  - Ubuntu: `sudo sed "s/it.example.com/<โดเมน>/" /opt/mrm/native/Caddyfile.example | sudo tee /opt/mrm/native/Caddyfile`
  - Windows: คัดลอก `C:\mrm-server\native\Caddyfile.example` เป็น `C:\mrm-server\native\Caddyfile`
    แล้วเปิดด้วย Notepad แก้ `it.example.com` เป็นโดเมนของระบบ

**ตรวจ:** ไฟล์ต้องชื่อ `.env` พอดี ไม่ใช่ `.env.txt`
(Ubuntu: `ls -a /opt/mrm/api` · Windows: `dir /a C:\mrm-server\api`) แล้วทำข้อ U7.2 / W5.2 ต่อ
