#!/bin/bash
# Cron gọi mỗi phút: master có commit mới thì build, sao lưu CSDL, chạy bản mới; hỏng thì quay về bản cũ.
# Nhật ký: deploy/auto-deploy.log. Deploy lại commit đang có: xoá deploy/.last-sha
set -uo pipefail
main() {
  cd "$(dirname "$0")/.." || exit 1
  exec 9>deploy/.lock; flock -n 9 || exit 0
  local repo="${REPO:-https://github.com/satago-vn/satago.git}" sha old new src ok=0
  log() { echo "$(date '+%F %T') $*"; }
  dc() { docker compose --env-file deploy/.env -f deploy/compose.yml "$@"; }
  use() { sed -i '/^IMAGE=/d' deploy/.env; echo "IMAGE=$1" >> deploy/.env; }
  healthy() { for _ in $(seq 1 30); do curl -fs -m 5 -o /dev/null http://127.0.0.1:3600/api/v1/health && curl -fs -m 5 -o /dev/null http://127.0.0.1:3600/ && return 0; sleep 2; done; return 1; }

  sha=$(timeout 30 git ls-remote "$repo" refs/heads/master | cut -f1)
  [[ "$sha" =~ ^[0-9a-f]{40}$ ]] || exit 0
  [ "$sha" = "$(cat deploy/.last-sha 2>/dev/null)" ] && exit 0
  # VPS dùng chung với Satarobo: thiếu RAM thì chờ phút sau.
  local free; free=$(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo)
  [ "$free" -ge 1600 ] || { log "RAM trống ${free}MB, chờ lượt sau"; exit 0; }

  log "Bắt đầu ${sha:0:7}"
  timeout 120 git fetch -q "$repo" master && [ "$(git rev-parse FETCH_HEAD)" = "$sha" ] || { log "Tải mã lỗi, thử lại lượt sau"; exit 0; }
  echo "$sha" > deploy/.last-sha   # commit hỏng không bị build lặp mỗi phút
  old=$(sed -n 's/^IMAGE=//p' deploy/.env); old="${old:-satago-prod-app:latest}"
  new="satago-prod-app:${sha:0:12}"
  src=$(mktemp -d); trap 'rm -rf "$src"' EXIT
  git archive "$sha" | tar -x -C "$src"
  docker buildx inspect satago >/dev/null 2>&1 || docker buildx create --name satago --driver docker-container \
    --driver-opt memory=1500m,memory-swap=1500m,cpu-period=100000,cpu-quota=200000 >/dev/null
  timeout 900 docker buildx build --builder satago --load --build-arg SITE_URL=https://satago.vn \
    -f deploy/Dockerfile -t "$new" --progress plain "$src" > deploy/build.log 2>&1 && ok=1
  docker buildx prune --builder satago -f --max-used-space 3gb >/dev/null 2>&1
  docker buildx stop satago >/dev/null 2>&1
  [ $ok = 1 ] || { log "BUILD LỖI ${sha:0:7}, web giữ bản cũ. Xem deploy/build.log"; exit 1; }

  mkdir -p -m 700 .data/backups-deploy
  (umask 077; dc exec -T db pg_dump -U satago -Fc satago > ".data/backups-deploy/$(date +%Y%m%d-%H%M%S).dump") || { log "SAO LƯU LỖI, dừng"; exit 1; }
  ls -1t .data/backups-deploy/*.dump | tail -n +11 | xargs -r rm --

  use "$new"
  if dc up -d --no-build init web worker >> deploy/build.log 2>&1 && healthy; then
    log "XONG ${sha:0:7}"
    docker images satago-prod-app --format '{{.Repository}}:{{.Tag}}' | grep -vxF -e "$new" -e "$old" | xargs -r docker rmi >/dev/null 2>&1
    exit 0
  fi
  log "BẢN MỚI ${sha:0:7} KHÔNG CHẠY, quay về $old"
  dc logs --tail 40 init web >> deploy/build.log 2>&1
  use "$old"
  dc up -d --no-build init web worker >> deploy/build.log 2>&1; healthy && log "Đã quay về bản cũ" || log "QUAY VỀ THẤT BẠI, cần xem tay"
  exit 1
}
main "$@"
