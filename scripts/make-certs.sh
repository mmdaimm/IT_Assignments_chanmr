#!/usr/bin/env bash
# สร้างใบรับรอง TLS ภายใน ให้ หน้าเว็บ → API → DB คุยกันแบบเข้ารหัส (รันโดย service "certs" ใน docker compose)
#   /certs/db   ca.pem cert.pem key.pem   (MySQL)
#   /certs/api  ca.pem cert.pem key.pem   (API: ใช้เปิด https และตรวจว่าเป็น DB ตัวจริง)
#   /certs/web  ca.pem                    (หน้าเว็บ: ใช้ตรวจว่าเป็น API ตัวจริง)
# กุญแจของ CA ไม่ถูกเก็บไว้ จึงไม่มีใครออกใบรับรองปลอมเพิ่มได้
# มีอยู่แล้วและเหลืออายุเกิน 30 วัน = ใช้ของเดิม ใกล้หมดอายุ = สร้างใหม่ทั้งชุดตอน docker compose up ครั้งถัดไป
set -euo pipefail

DAYS=3650
fresh() { openssl x509 -checkend $((30 * 86400)) -noout -in "$1" >/dev/null 2>&1; }
same() { [ "$(cat "$1" 2>/dev/null)" = "$(cat "$2" 2>/dev/null)" ]; }
signed() { openssl verify -CAfile /certs/web/ca.pem "$1" >/dev/null 2>&1; }

if fresh /certs/web/ca.pem &&
  fresh /certs/db/cert.pem && signed /certs/db/cert.pem && [ -s /certs/db/key.pem ] &&
  same /certs/web/ca.pem /certs/db/ca.pem && same /certs/web/ca.pem /certs/api/ca.pem &&
  fresh /certs/api/cert.pem && signed /certs/api/cert.pem && [ -s /certs/api/key.pem ]; then
  echo "ใบรับรองภายในยังใช้ได้"
  exit 0
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
cd "$TMP"
openssl req -x509 -newkey rsa:3072 -nodes -sha256 -days "$DAYS" -subj "/CN=MRM internal CA" \
  -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign,cRLSign" \
  -keyout ca-key.pem -out ca.pem 2>/dev/null

# issue <ชื่อ service> <uid ที่รัน service>
issue() {
  openssl req -newkey rsa:3072 -nodes -sha256 -subj "/CN=$1" -keyout key.pem -out req.pem 2>/dev/null
  printf 'subjectAltName=DNS:%s\nextendedKeyUsage=serverAuth\nbasicConstraints=CA:FALSE\n' "$1" >ext.cnf
  openssl x509 -req -in req.pem -CA ca.pem -CAkey ca-key.pem -CAcreateserial -sha256 -days "$DAYS" \
    -extfile ext.cnf -out cert.pem 2>/dev/null
  install -m 644 ca.pem cert.pem "/certs/$1/"
  install -m 400 -o "$2" -g "$2" key.pem "/certs/$1/key.pem"
}
issue db "$(id -u mysql)"
issue api 1000 # user node
install -m 644 ca.pem /certs/web/ca.pem
echo "สร้างใบรับรองภายในใหม่แล้ว (อายุ $DAYS วัน)"
