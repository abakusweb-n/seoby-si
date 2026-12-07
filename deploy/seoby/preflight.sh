#!/usr/bin/env bash
# Read-only Linux host checks. Does not install, start, or modify anything.
set -u

status=0
printf 'seoby.si Docker host preflight (read-only)\n'
if [[ -r /etc/os-release ]]; then
  awk -F= '/^(PRETTY_NAME|VERSION_ID)=/ { print }' /etc/os-release
fi
printf '\nArchitecture: '
architecture=$(uname -m)
printf '%s\n' "$architecture"
case "$architecture" in
  x86_64|aarch64) ;;
  *) printf 'BLOCKER: the pinned image supports amd64 and arm64 only.\n'; status=1 ;;
esac
printf 'Kernel page size: '
page_size=$(getconf PAGESIZE)
printf '%s\n' "$page_size"
if [[ "$page_size" != 4096 ]]; then
  printf 'BLOCKER: the upstream runtime requires 4096-byte memory pages.\n'
  status=1
fi
printf '\nCPU cores: '
getconf _NPROCESSORS_ONLN
uptime
printf '\nMemory:\n'
free -h
available_kib=$(awk '/^MemAvailable:/ { print $2 }' /proc/meminfo)
if [[ -z "$available_kib" || "$available_kib" -lt 4194304 ]]; then
  printf 'REVIEW: less than 4 GiB currently available; check capacity alongside existing sites.\n'
  status=1
fi
printf '\nDisk space:\n'
df -h /
if [[ -d /var/lib ]]; then df -h /var/lib; fi
printf '\nDocker:\n'
if command -v docker >/dev/null 2>&1; then
  if ! docker info --format 'Server {{.ServerVersion}} | architecture {{.Architecture}} | data root {{.DockerRootDir}}'; then
    printf 'BLOCKER: Docker daemon is unavailable or this user cannot access it.\n'
    status=1
  fi
  if ! docker compose version; then
    printf 'BLOCKER: Docker Compose v2 plugin is required.\n'
    status=1
  fi
else
  printf 'BLOCKER: Docker is not installed.\n'
  status=1
fi
printf '\nNode (used by the upstream backup utility):\n'
if command -v node >/dev/null 2>&1; then
  node --version
else
  printf 'REVIEW: no host Node runtime; arrange one before backup/restore.\n'
  status=1
fi
printf '\nProposed local port 3001:\n'
if command -v ss >/dev/null 2>&1; then
  if listeners=$(ss -H -ltn 'sport = :3001' 2>&1); then
    if [[ -n "$listeners" ]]; then
      printf '%s\nREVIEW: port check returned output; confirm availability before launch.\n' "$listeners"
      status=1
    else
      printf 'No TCP listener detected.\n'
    fi
  else
    printf 'REVIEW: unable to inspect listeners; port availability is unknown.\n'
    status=1
  fi
else
  printf 'REVIEW: ss unavailable; verify port availability separately.\n'
  status=1
fi
printf '\nNo host changes made. Review capacity and Plesk routing before installation.\n'
exit "$status"
