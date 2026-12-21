#!/usr/bin/env bash
# สำรองฐานข้อมูลและไฟล์อัปโหลดของชุด Docker แบบเข้ารหัส (AES-256)
# ข้อมูลถูกเข้ารหัสก่อนเขียนลงดิสก์ ไม่มีไฟล์ที่อ่านได้ค้างไว้
#
# ไฟล์สำรองไม่มี DATA_ENCRYPTION_KEY: กู้คืนแล้วต้องใช้กุญแจเดิมถึงอ่านเบอร์โทร/TeamViewer/หมายเหตุ/เอกสารได้
# จดกุญแจนี้และ BACKUP_PASSWORD เก็บไว้นอก server
#
# ใช้ในโฟลเดอร์ที่มี docker compose และ .env (ต้องตั้ง BACKUP_PASSWORD):
#   bash backup.sh                                             ชุด standalone (ในโฟลเดอร์ที่ build ได้)
#   COMPOSE_FILE=docker-compose.prod.yml bash scripts/backup.sh  ชุด Docker production
#   BACKUP_DIR=/ที่เก็บ bash backup.sh                           เลือกที่เก็บ (ค่าเริ่มต้น ~/mrm-backup)
#
# เข้ารหัสไฟล์สำรองเดิมที่ยังไม่ได้เข้ารหัส:  bash backup.sh --encrypt ไฟล์.sql   (ไม่ลบต้นฉบับ)
# ถอดรหัส:                              bash backup.sh --decrypt ไฟล์.gpg > ไฟล์
# กู้คืน DB (เขียนทับข้อมูลปัจจุบัน):
#   bash backup.sh --decrypt db-....sql.gz.gpg | gunzip | docker compose exec -T db \
#     sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot --default-character-set=utf8mb4 "$MYSQL_DATABASE"'
# กู้คืนไฟล์อัปโหลด:
#   bash backup.sh --decrypt uploads-....tar.gz.gpg | docker compose exec -T api sh -c 'tar -C /app/uploads -xzf -'
set -euo pipefail

if [ -z "${BACKUP_PASSWORD:-}" ] && [ -f .env ]; then
  BACKUP_PASSWORD="$(grep '^BACKUP_PASSWORD=' .env | tail -1 | cut -d= -f2- | tr -d '"\r')" || true
fi
if [ "${#BACKUP_PASSWORD}" -lt 16 ]; then
  echo "ตั้ง BACKUP_PASSWORD ใน .env อย่างน้อย 16 ตัวอักษรก่อน (สุ่มได้ด้วย: openssl rand -hex 24)" >&2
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
  --encrypt)
    PART="$2.gpg.part"
    encrypt <"$2" >"$PART"
    [ "$(decrypt "$PART" | sha256sum)" = "$(sha256sum <"$2")" ]
    mv "$PART" "$2.gpg"
    PART=""
    echo "เข้ารหัสแล้วและตรวจว่าถอดกลับได้ตรงกัน: $2.gpg"
    exit
    ;;
  "") ;;
  *)
    echo "ไม่รู้จักคำสั่ง $1" >&2
    exit 1
    ;;
esac

DIR="${BACKUP_DIR:-$HOME/mrm-backup}"
STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$DIR"

# เขียนเป็น .part ก่อน ตรวจว่าถอดรหัสและอ่านได้ครบแล้วค่อยเปลี่ยนชื่อ
PART="$DIR/db-$STAMP.sql.gz.gpg.part"
docker compose exec -T db sh -c \
  'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqldump -uroot --single-transaction --routines --default-character-set=utf8mb4 "$MYSQL_DATABASE"' |
  gzip | encrypt >"$PART"
decrypt "$PART" | gunzip | tail -1 | grep -q "Dump completed"
mv "$PART" "${PART%.part}"
echo "ฐานข้อมูล: ${PART%.part}"

PART="$DIR/uploads-$STAMP.tar.gz.gpg.part"
docker compose exec -T api sh -c 'tar -C /app/uploads -czf - .' | encrypt >"$PART"
decrypt "$PART" | tar -tzf - >/dev/null
FILES="$(decrypt "$PART" | tar -tzf - | grep -vc '/$' || true)"
mv "$PART" "${PART%.part}"
echo "ไฟล์อัปโหลด $FILES ไฟล์: ${PART%.part}"
PART=""
