#!/usr/bin/env bash
# 운영 서버 배포 스크립트 (2026-11-28). 서버에서 user 계정으로 실행합니다.
#   bash deploy-2026-11-28.sh
# 지금 운영 중인 phase3 릴리스 폴더의 서버를, 최신 main(ed643b5)으로 빌드한
# ~/bowling-score-manager 의 PM2 서버로 바꿉니다. DB는 같은 파일을 그대로 씁니다.
# 문제가 생기면 그 자리에서 멈춥니다. 새 서버가 응답하지 않으면 기존 서버를 다시 띄웁니다.
# 출력 전체를 그대로 붙여 주세요. (.env 값은 출력하지 않습니다)
set -euo pipefail

APP=~/bowling-score-manager
OLD=~/bowling-releases/phase3-88557b8-20261120/app
BACKUP=~/deploy-backup-2026-11-28
EXPECTED=f871b5d
cd "$APP"

echo "== 1. 현재 상태 확인"
git rev-parse --abbrev-ref HEAD
git log -1 --oneline
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "추적 중인 파일에 커밋되지 않은 변경이 있어 멈춥니다:"; git status --short --untracked-files=no; exit 1
fi
[ -d "$OLD" ] || { echo "기존 릴리스 폴더 $OLD 가 없어 멈춥니다."; exit 1; }
OLD_PID=$(ss -ltnp 'sport = :3000' 2>/dev/null | grep -o 'pid=[0-9]*' | head -1 | cut -d= -f2 || true)
[ -n "$OLD_PID" ] || { echo "3000번 포트에서 도는 서버를 찾지 못해 멈춥니다."; exit 1; }
OLD_CWD=$(readlink "/proc/$OLD_PID/cwd" || true)
echo "기존 서버: PID $OLD_PID, 폴더 $OLD_CWD"
case "$OLD_CWD" in */bowling-releases/*) ;; *) echo "예상과 다른 서버라 멈춥니다."; exit 1;; esac

echo "== 2. 환경변수 이름 비교 (값은 출력하지 않음)"
names() { grep -E '^[A-Za-z_][A-Za-z0-9_]*=' "$1" 2>/dev/null | cut -d= -f1 | sort -u; }
for f in .env .env.production .env.local; do
  if [ -f "$OLD/$f" ]; then
    missing=$(comm -23 <(names "$OLD/$f") <(names "$APP/$f") || true)
    if [ -n "$missing" ]; then
      echo "운영본 $f 에는 있고 $APP/$f 에는 없는 항목:"; echo "$missing"
      echo "이 항목이 빠지면 기능이 멈출 수 있어 여기서 멈춥니다."; exit 1
    fi
    echo "$f: 운영본 항목이 모두 있음"
  fi
done

echo "== 3. 배포 직전 DB 백업 (WAL 안전 방식)"
DB=$(grep -E '^DATABASE_URL=' .env | head -1 | sed -E 's/^DATABASE_URL="?file:([^"]*)"?.*/\1/')
case "$DB" in /*) ;; *) DB="$APP/prisma/${DB#./}";; esac
echo "DB 파일: $DB"
mkdir -p "$BACKUP"
sqlite3 "$DB" ".backup '$BACKUP/dev-predeploy.db'"
sqlite3 "$BACKUP/dev-predeploy.db" "PRAGMA integrity_check;"
ls -l "$BACKUP/dev-predeploy.db"

echo "== 4. 운영본에 올라온 업로드 파일 가져오기 (덮어쓰거나 지우지 않음)"
if [ -d "$OLD/public/uploads" ]; then
  mkdir -p public/uploads
  cp -rn "$OLD/public/uploads/." public/uploads/
  echo "운영본 업로드 $(find "$OLD/public/uploads" -type f | wc -l)개, 현재 $(find public/uploads -type f | wc -l)개"
fi

echo "== 5. 새 main 받기 (fast-forward만 허용)"
git fetch origin main
git merge --ff-only origin/main
git log -1 --oneline
git merge-base --is-ancestor "$EXPECTED" HEAD || { echo "main이 $EXPECTED 를 포함하지 않아 멈춥니다."; exit 1; }

echo "== 6. 의존성 설치, 마이그레이션, 빌드 (이 단계까지는 기존 서버가 계속 돌아갑니다)"
rm -rf .next
npm ci
npx prisma migrate status || true
npx prisma migrate deploy
npm run build

echo "== 7. 기존 서버를 멈추고 PM2로 새 서버 시작"
kill "$OLD_PID"
for i in $(seq 1 20); do kill -0 "$OLD_PID" 2>/dev/null || break; sleep 1; done
kill -0 "$OLD_PID" 2>/dev/null && { echo "기존 서버가 멈추지 않아 강제 종료합니다."; kill -9 "$OLD_PID"; }
pm2 delete bowling-manager >/dev/null 2>&1 || true
pm2 start ecosystem.config.js
sleep 10

echo "== 8. 동작 확인"
home=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/ || true)
health=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/mobile/v1/health || true)
sitemap=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/sitemap.xml || true)
echo "홈: $home / 앱 API: $health / 사이트맵: $sitemap"
if [ "$home" != "200" ] || [ "$health" != "200" ]; then
  echo "새 서버가 정상 응답하지 않아 기존 서버로 되돌립니다."
  pm2 logs bowling-manager --lines 40 --nostream --err || true
  pm2 delete bowling-manager || true
  (cd "$OLD" && nohup node_modules/.bin/next start -p 3000 > ~/rollback-2026-11-28.log 2>&1 &)
  sleep 10
  curl -s -o /dev/null -w "되돌린 서버 홈: %{http_code}\n" http://localhost:3000/ || true
  exit 1
fi
pm2 save
pm2 status bowling-manager
pm2 logs bowling-manager --lines 20 --nostream --err || true

echo "== 완료"
echo "서버가 재부팅돼도 자동으로 뜨게 하려면 'pm2 startup' 이 알려주는 sudo 명령을 한 번 실행해 주세요."
