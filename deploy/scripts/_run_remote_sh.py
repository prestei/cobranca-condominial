import os
import sys

import paramiko

pw = os.environ["DEPLOY_PASSWORD"]
host = os.environ.get("DEPLOY_HOST", "162.35.101.207")
local = sys.argv[1]
remote = "/tmp/" + os.path.basename(local).replace("\\", "/")

c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect(host, username="root", password=pw, timeout=30, allow_agent=False, look_for_keys=False)
sftp = c.open_sftp()
sftp.put(local, remote)
sftp.close()
_, stdout, stderr = c.exec_command(f"sed -i 's/\\r$//' {remote} && bash {remote}", get_pty=True, timeout=300)
while True:
    line = stdout.readline()
    if not line:
        break
    sys.stdout.write(line)
rest = stdout.read().decode()
if rest:
    sys.stdout.write(rest)
err = stderr.read().decode()
if err.strip():
    sys.stderr.write(err)
sys.exit(stdout.channel.recv_exit_status())