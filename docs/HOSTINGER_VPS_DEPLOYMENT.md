# NAPOLI-01A — Hostinger VPS Production Deployment Guide

## 1. System Requirements & Hostinger Sizing
- **Recommended Hostinger Plan**: KVM 4 (4 vCPU, 16 GB RAM, 200 GB NVMe Disk) or minimum KVM 2 (2 vCPU, 8 GB RAM).
- **Operating System**: Ubuntu 22.04 LTS / 24.04 LTS 64-bit minimal install.
- **Canonical Domain Target**: `www.rvrconsult.com` or `www.rvrHub.com` (configurable via `APP_DOMAIN`).

---

## 2. Server Hardening & Baseline Setup

### 2.1 SSH Key Authentication & Disable Root Login
```bash
# Add a dedicated deployment user
adduser napoli
usermod -aG sudo napoli

# Copy your public key to the new user
mkdir -p /home/napoli/.ssh
cp /root/.ssh/authorized_keys /home/napoli/.ssh/
chown -R napoli:napoli /home/napoli/.ssh
chmod 700 /home/napoli/.ssh
chmod 600 /home/napoli/.ssh/authorized_keys

# Edit SSH configuration
sudo nano /etc/ssh/sshd_config
# Set:
# PermitRootLogin no
# PasswordAuthentication no
# PubkeyAuthentication yes
sudo systemctl restart ssh
```

### 2.2 UFW Firewall Configuration
```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp comment 'SSH'
sudo ufw allow 80/tcp comment 'HTTP Let\'s Encrypt'
sudo ufw allow 443/tcp comment 'HTTPS Secure Traffic'
sudo ufw enable
```
*Note: PostgreSQL port 5432 is NEVER exposed through the firewall or bound to public interfaces.*

### 2.3 Install Docker Engine & Compose Plugin
```bash
sudo apt update && sudo apt install -y ca-certificates curl gnupg lsb-release
sudo mkdir -p /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(lsb_release -cs) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
sudo usermod -aG docker napoli
```

---

## 3. Application Deployment via Docker Compose

### 3.1 Repository Setup & Environment Configuration
```bash
# Switch to napoli user
su - napoli
mkdir -p /home/napoli/app
cd /home/napoli/app

# Pull code and setup production environment
git clone <REPOSITORY_URL> .
cp .env.production.example .env.production
nano .env.production
```

### 3.2 SSL Certificate Generation (Let's Encrypt Certbot)
```bash
sudo apt install -y certbot
# Stop temporary nginx if running, obtain certificate
sudo certbot certonly --standalone -d www.rvrconsult.com -d rvrconsult.com --email info@rvrconsult.com --agree-tos --non-interactive
```

### 3.3 Production Docker Compose Launch
```bash
docker compose -f docker-compose.production.yml up -d --build
docker compose exec backend npm run db:migrate:deploy
docker compose exec backend npm run db:seed:production
```

---

## 4. Automated Encrypted Backup & Disaster Recovery

### 4.1 Daily Encrypted Backup Script (`/home/napoli/scripts/backup.sh`)
```bash
#!/bin/bash
set -e

BACKUP_DIR="/home/napoli/backups"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
ENC_KEY_FILE="/home/napoli/.backup_encryption.key"
RETENTION_DAYS=30

mkdir -p "$BACKUP_DIR"

# 1. Dump PostgreSQL into compressed stream and encrypt with AES-256-CBC
docker exec napoli-postgres pg_dump -U napoli_user napoli_db | \
  gzip | \
  openssl enc -aes-256-cbc -salt -pbkdf2 -pass file:"$ENC_KEY_FILE" -out "$BACKUP_DIR/napoli_db_$TIMESTAMP.sql.gz.enc"

# 2. Verify file size is greater than 10KB
FILESIZE=$(stat -c%s "$BACKUP_DIR/napoli_db_$TIMESTAMP.sql.gz.enc")
if [ "$FILESIZE" -lt 10240 ]; then
  echo "Backup failed: File size too small ($FILESIZE bytes)" | mail -s "NAPOLI BACKUP ALERT" info@rvrconsult.com
  exit 1
fi

# 3. Clean up older backups beyond retention
find "$BACKUP_DIR" -type f -name "napoli_db_*.sql.gz.enc" -mtime +"$RETENTION_DAYS" -delete

echo "Backup successful: $BACKUP_DIR/napoli_db_$TIMESTAMP.sql.gz.enc ($FILESIZE bytes)"
```

### 4.2 Automated Restore Verification Procedure
```bash
# To test backup integrity without affecting production:
openssl enc -d -aes-256-cbc -pbkdf2 -pass file:"$ENC_KEY_FILE" -in "$BACKUP_FILE" | gunzip | docker exec -i napoli-postgres-test psql -U napoli_user -d napoli_test_db
```
