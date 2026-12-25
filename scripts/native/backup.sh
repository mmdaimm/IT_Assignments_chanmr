#!/usr/bin/env bash
# สำรองฐานข้อมูลและไฟล์อัปโหลดแบบเข้ารหัส (AES-256) สำหรับเครื่องที่ติดตั้งตามคู่มือ DEPLOY.md
# ใช้ได้ทั้ง Ubuntu และ Windows (รันผ่าน Git Bash) · ไม่มีไฟล์ที่อ่านได้ค้างบนดิสก์
#
# อ่านค่าจาก api/.env ในโฟลเดอร์เดียวกับสคริปต์นี้:
#   DB_HOST DB_PORT DB_USER DB_PASSWORD DB_NAME DB_SSL_CA  ต่อฐานข้อมูล
#   UPLOAD_DIR       โฟลเดอร์ไฟล์อัปโหลด
#   BACKUP_PASSWORD  รหัสเข้ารหัสไฟล์สำรอง (อย่างน้อย 16 ตัว)
#   BACKUP_DIR       ที่เก็บไฟล์สำรอง
#   BACKUP_KEEP_DAYS ลบไฟล์สำรองที่เก่ากว่านี้ (ค่าเริ่มต้น 30 วัน · 0 = ไม่ลบ)
#
# ใช้:
#   bash backup.sh                              สำรองตอนนี้
#   bash backup.sh --decrypt ไฟล์.gpg > ไฟล์      ถอดรหัสไฟล์สำรอง (ใช้ตอนกู้คืน)
#
# ไฟล์สำรองไม่มี DATA_ENCRYPTION_KEY: กู้คืนแล้วต้องใช้กุญแจเดิมถึงอ่านเบอร์โทร/TeamViewer/หมายเหตุ/เอกสารได้
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ENV_FILE="${API_ENV:-$HERE/api/.env}"
if [ ! -f "$ENV_FILE" ]; then
  echo "ไม่พบ $ENV_FILE (ต้องวางสคริปต์นี้ไว้ในโฟลเดอร์โปรแกรม ข้างโฟลเดอร์ api)" >&2
  exit 1
fi

# อ่านค่าจาก .env โดยไม่รันไฟล์นั้น (ตัด \r และเครื่องหมายคำพูดรอบค่า)
envval() {
  { grep "^$1=" "$ENV_FILE" || true; } | tail -1 | cut -d= -f2- | tr -d '\r' |
    sed -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/"
}
# Windows (Git Bash): แปลง C:/... เป็น /c/... ให้คำสั่งของ bash ใช้ได้
unixpath() { if command -v cygpath >/dev/null 2>&1; then cygpath -u "$1"; else printf '%s' "$1"; fi; }
winpath() { if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else printf '%s' "$1"; fi; }

BACKUP_PASSWORD="$(envval BACKUP_PASSWORD)"
if [ "${#BACKUP_PASSWORD}" -lt 16 ]; then
  echo "ตั้ง BACKUP_PASSWORD ใน $ENV_FILE อย่างน้อย 16 ตัวอักษรก่อน" >&2
  exit 1
fi

umask 077
GNUPGHOME="$(mktemp -d)"
export GNUPGHOME
PART=""
cleanup() {
  gpgconf --kill gpg-agent 2>/dev/null || true
  rm -rf "$GNUPGHOME"
  if [ -n "$PART" ]; then rm -f "$PART"; fi
}
trap cleanup EXIT

GPG=(gpg --batch --quiet --no-symkey-cache --pinentry-mode loopback --passphrase-fd 3)
encrypt() { "${GPG[@]}" --symmetric --cipher-algo AES256 --s2k-digest-algo SHA512 --s2k-count 65011712 -o - 3<<<"$BACKUP_PASSWORD"; }
decrypt() { "${GPG[@]}" --decrypt "$1" 3<<<"$BACKUP_PASSWORD"; }

case "${1:-}" in
  --decrypt)
    decrypt "$2"
    exit
    ;;
  "") ;;
  *)
    echo "ไม่รู้จักคำสั่ง $1" >&2
    exit 1
    ;;
esac

# หา mysqldump: ใน PATH หรือที่ติดตั้งของ MySQL บน Windows
MYSQLDUMP="${MYSQLDUMP:-}"
if [ -z "$MYSQLDUMP" ]; then
  if command -v mysqldump >/dev/null 2>&1; then
    MYSQLDUMP=mysqldump
  else
    for f in "/c/Program Files/MySQL/MySQL Server "*/bin/mysqldump.exe; do
      if [ -f "$f" ]; then MYSQLDUMP="$f"; fi
    done
  fi
fi
if [ -z "$MYSQLDUMP" ]; then
  echo "ไม่พบโปรแกรม mysqldump (มากับ MySQL)" >&2
  exit 1
fi

DIR="$(envval BACKUP_DIR)"
DIR="$(unixpath "${DIR:-$HOME/mrm-backup}")"
UPLOADS="$(envval UPLOAD_DIR)"
UPLOADS="$(unixpath "${UPLOADS:-$HERE/api/uploads}")"
STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$DIR"

# รหัสผ่าน DB อยู่ในไฟล์ชั่วคราว (สิทธิ์ 600 ลบเมื่อจบ) ไม่ใส่ใน command line ที่โปรแกรมอื่นมองเห็น
CNF="$GNUPGHOME/my.cnf"
HOST="$(envval DB_HOST)"
PORT="$(envval DB_PORT)"
CA="$(envval DB_SSL_CA)"
{
  echo "[client]"
  echo "host=${HOST:-127.0.0.1}"
  echo "port=${PORT:-3306}"
  echo "user=\"$(envval DB_USER)\""
  echo "password=\"$(envval DB_PASSWORD)\""
  if [ -n "$CA" ]; then
    echo "ssl-ca=\"$(winpath "$CA")\""
    echo "ssl-mode=VERIFY_CA"
  fi
} >"$CNF"

# เขียนเป็น .part ก่อน ตรวจว่าถอดรหัสและอ่านได้ครบแล้วค่อยเปลี่ยนชื่อ
PART="$DIR/db-$STAMP.sql.gz.gpg.part"
"$MYSQLDUMP" --defaults-extra-file="$(winpath "$CNF")" --single-transaction --no-tablespaces \
  --default-character-set=utf8mb4 "$(envval DB_NAME)" | gzip | encrypt >"$PART"
decrypt "$PART" | gunzip | tail -1 | grep -q "Dump completed"
mv "$PART" "${PART%.part}"
echo "ฐานข้อมูล: ${PART%.part}"

PART="$DIR/uploads-$STAMP.tar.gz.gpg.part"
tar -C "$UPLOADS" -czf - . | encrypt >"$PART"
FILES="$(decrypt "$PART" | tar -tzf - | grep -vc '/$' || true)"
mv "$PART" "${PART%.part}"
echo "ไฟล์อัปโหลด $FILES ไฟล์: ${PART%.part}"
PART=""

# ลบไฟล์สำรองเก่า (เฉพาะไฟล์ที่สคริปต์นี้สร้าง)
KEEP="$(envval BACKUP_KEEP_DAYS)"
KEEP="${KEEP:-30}"
if [ "$KEEP" -gt 0 ] 2>/dev/null; then
  find "$DIR" -maxdepth 1 -type f \( -name 'db-*.sql.gz.gpg' -o -name 'uploads-*.tar.gz.gpg' \) -mtime +"$KEEP" -print -delete |
    sed 's/^/ลบไฟล์เก่า: /'
fi
echo "สำรองเสร็จ $(date '+%Y-%m-%d %H:%M')"
