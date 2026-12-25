@echo off
rem MRM daily backup - run by Windows Task Scheduler (see DEPLOY.md step W9)
if not exist C:\mrm-data\logs mkdir C:\mrm-data\logs
"C:\Program Files\Git\bin\bash.exe" -lc "bash /c/mrm-server/backup.sh" >> C:\mrm-data\logs\backup.log 2>&1
