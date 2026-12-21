#!/usr/bin/env bash
set -euo pipefail
# One command: bash setup_pi.sh
sudo hostnamectl set-hostname nova-pi || true
sudo apt-get update
sudo apt-get install -y avahi-daemon python3
sudo systemctl enable --now avahi-daemon
mkdir -p "$HOME/.config/nova" "$HOME/.config/nova/models/piper"
if [ ! -f "$HOME/.config/nova/token" ]; then python3 -c "import secrets;print(secrets.token_urlsafe(32))" > "$HOME/.config/nova/token"; chmod 600 "$HOME/.config/nova/token"; fi
echo "NOVA Pi ready at http://nova-pi.local:8000"
echo "Dashboard WebSocket: ws://nova-pi.local:8765"
echo "Secure token saved in ~/.config/nova/token"
echo "Start backend with NOVA_TOKEN from that file. Reconnect is automatic in dashboard and Pi client."
echo "Hybrid NOVA: cloud dataset primary, essential cache and offline queue in ~/.config/nova"
echo "Whisper and Piper run on device always. Sync starts instantly on reconnect."
