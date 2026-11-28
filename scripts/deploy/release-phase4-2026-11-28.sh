#!/usr/bin/env bash
# 2026-11-28: 운영 방식(릴리스 폴더 + Node 24 PM2 + systemd) 그대로 새 릴리스 phase4를 만들고 전환합니다.
# 서버에서 user 계정으로 실행합니다. 빌드가 끝날 때까지 기존 서버는 그대로 돌아갑니다.
# 새 서버가 정상 응답하지 않으면 phase3로 자동으로 되돌립니다. 마지막에 재부팅 대비 설정을 위해 sudo 비밀번호를 한 번 묻습니다.
set -euo pipefail

COMMIT=f871b5d
R=phase4-f871b5d-20261128
OLD=phase3-88557b8-20261120
REPO=/home/user/bowling-score-manager
A=/home/user/bowling-releases/$R/app
C=/home/user/bowling-service-config/$R
OLDC=/home/user/bowling-service-config/$OLD/ecosystem.config.cjs
NODE_BIN=/home/user/bowling-runtimes/node-v24.22.2/bin
PM2_JS=/home/user/bowling-runtimes/pm2-7.1.2/node_modules/pm2/bin/pm2
export PATH=$NODE_BIN:/usr/bin:/bin
export PM2_HOME=/home/user/.bm91-pm2-prod PM2_DISABLE_VERSION_CHECK=true
pm2() { "$NODE_BIN/node" "$PM2_JS" "$@"; }

echo "== 1. 새 릴리스 폴더 만들기 ($R)"
[ -e "$A" ] && { echo "$A 가 이미 있어 멈춥니다. 다시 하려면 rm -rf /home/user/bowling-releases/$R 후 실행하세요."; exit 1; }
git -C "$REPO" fetch origin main
git -C "$REPO" cat-file -e "$COMMIT^{commit}"
mkdir -p "$A" "$C"
chmod 700 "/home/user/bowling-releases/$R" "$C"
git -C "$REPO" archive "$COMMIT" | tar -x -C "$A"
ln -s "$(readlink /home/user/bowling-releases/$OLD/app/.env.production.local)" "$A/.env.production.local"
[ -f /home/user/bowling-releases/$OLD/app/.npmrc ] && cp -p /home/user/bowling-releases/$OLD/app/.npmrc "$A/.npmrc"
node -v

echo "== 2. 설치와 빌드 (Node 24, 기존 서버는 계속 동작)"
cd "$A"
npm ci --no-audit --no-fund
npm run build

echo "== 3. 새 PM2 설정 (기존 설정에서 폴더 경로만 바꿈)"
sed "s#/bowling-releases/$OLD/#/bowling-releases/$R/#g" "$OLDC" > "$C/ecosystem.config.cjs"
chmod 600 "$C/ecosystem.config.cjs"
grep -c "$R" "$C/ecosystem.config.cjs"

echo "== 4. 전환"
pm2 delete bowlingmanager-v24
pm2 start "$C/ecosystem.config.cjs" --env production
sleep 15
PID=$(ss -ltnp 'sport = :3000' | grep -o 'pid=[0-9]*' | head -1 | cut -d= -f2 || true)
CWD=$( [ -n "$PID" ] && readlink /proc/$PID/cwd || echo none)
home=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/ || true)
health=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/mobile/v1/health || true)
echo "포트 3000: PID $PID, 폴더 $CWD / 홈: $home / 앱 API: $health"
if [ "$CWD" != "$A" ] || [ "$home" != "200" ] || [ "$health" != "200" ]; then
  echo "새 서버가 정상이 아니어서 phase3로 되돌립니다."
  pm2 logs bowlingmanager-v24 --lines 40 --nostream --err || true
  pm2 delete bowlingmanager-v24 || true
  pm2 start "$OLDC" --env production
  sleep 15
  pm2 save
  curl -s -o /dev/null -w "되돌린 서버 홈: %{http_code}\n" http://localhost:3000/ || true
  exit 1
fi
pm2 save
pm2 ls

echo "== 5. 재부팅해도 새 릴리스로 뜨게 systemd 설정 추가 (sudo 비밀번호 입력)"
DROPIN=/etc/systemd/system/pm2-bowling-v24.service.d/zz-$R.conf
START=$(systemctl show -p ExecStart pm2-bowling-v24.service --value | grep -o 'argv\[\]=[^;]*' | sed 's/^argv\[\]=//' | sed "s#/bowling-service-config/$OLD/#/bowling-service-config/$R/#")
printf '[Service]\nWorkingDirectory=%s\nExecStart=\nExecStart=%s\n' "$A" "$START" > /tmp/$R.conf
cat /tmp/$R.conf
if sudo install -m 644 /tmp/$R.conf "$DROPIN" && sudo systemctl daemon-reload; then
  systemctl show -p WorkingDirectory pm2-bowling-v24.service
else
  echo "sudo를 못 해서 재부팅 대비 설정은 건너뜁니다. 지금 서버는 새 릴리스로 정상 동작 중입니다."
fi
rm -f /tmp/$R.conf
echo "== 완료"
echo "되돌리기: PM2_HOME=$PM2_HOME $NODE_BIN/node $PM2_JS delete bowlingmanager-v24 && PM2_HOME=$PM2_HOME $NODE_BIN/node $PM2_JS start $OLDC --env production && PM2_HOME=$PM2_HOME $NODE_BIN/node $PM2_JS save && sudo rm $DROPIN && sudo systemctl daemon-reload"
