"""One-time production build protection; never starts a site deployment.

Run with --apply on the production VPS. Creates only a dedicated 4 GiB swap
file/unit and a resource drop-in for dimohod-deploy.service. Existing swap
files are validated, never reformatted. Other applications are not restarted.
"""
import argparse
import fcntl
import os
from pathlib import Path
import shutil
import stat
import subprocess

RUNTIME = Path('/home/dimohod-production-runtime')
SWAP = RUNTIME / 'dimohod-build.swap'
DROPIN = Path('/etc/systemd/system/dimohod-deploy.service.d/resources.conf')
SIZE = 4 * 1024 ** 3


def run(*args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true', required=True)
    parser.parse_args()
    if os.geteuid() != 0:
        raise SystemExit('Run as root on the production VPS.')
    if not Path('/home/dimohod-production/current').is_symlink():
        raise SystemExit('Expected native production current symlink.')
    command = run('systemctl', 'show', 'dimohod-deploy.service', '-p', 'ExecStart',
                  '--value', capture_output=True, text=True).stdout
    if '/deploy/native-production.py' not in command:
        raise SystemExit('Not the production deploy service; refusing to change this host.')
    state = run('systemctl', 'show', 'dimohod-deploy.service', '-p', 'ActiveState',
                '--value', capture_output=True, text=True).stdout.strip()
    if state in ('active', 'activating', 'deactivating'):
        raise SystemExit('A deployment is running; retry after it has finished.')
    with (RUNTIME / 'private/deploy.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if SWAP.is_symlink():
            raise SystemExit('Refusing a symlink swap file.')
        if SWAP.exists():
            info = SWAP.stat()
            if not stat.S_ISREG(info.st_mode) or info.st_size != SIZE or info.st_uid != 0 or stat.S_IMODE(info.st_mode) != 0o600:
                raise SystemExit('Existing swap file has unexpected size, owner or permissions.')
            kind = run('blkid', '-p', '-s', 'TYPE', '-o', 'value', str(SWAP),
                       capture_output=True, text=True).stdout.strip()
            if kind != 'swap':
                raise SystemExit('Existing file is not swap; it will not be overwritten.')
        else:
            if shutil.disk_usage(RUNTIME).free < 12 * 1024 ** 3:
                raise SystemExit('Require 12 GiB free before allocating swap.')
            fd = os.open(SWAP, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
            os.close(fd)
            run('fallocate', '-l', str(SIZE), str(SWAP))
            run('mkswap', str(SWAP), stdout=subprocess.DEVNULL)
        name = run('systemd-escape', '--path', '--suffix=swap', str(SWAP),
                   capture_output=True, text=True).stdout.strip()
        unit = Path('/etc/systemd/system') / name
        content = (
            '[Unit]\nDescription=Dimohod build swap reserve\n\n'
            f'[Swap]\nWhat={SWAP}\nOptions=pri=10\n\n'
            '[Install]\nWantedBy=swap.target\n'
        )
        if unit.exists() and unit.read_text() != content:
            raise SystemExit('Existing swap unit differs; refusing to overwrite it.')
        unit.write_text(content)
        DROPIN.parent.mkdir(exist_ok=True)
        limits = (
            f'[Unit]\nRequires={name}\nAfter={name}\n\n'
            '[Service]\nMemoryAccounting=true\nMemoryHigh=1536M\nMemoryMax=2G\n'
            'MemorySwapMax=2G\nCPUQuota=100%\nNice=10\nIOWeight=50\n'
        )
        if DROPIN.exists() and DROPIN.read_text() != limits:
            raise SystemExit('Existing resource limits differ; refusing to overwrite them.')
        DROPIN.write_text(limits)
        run('systemctl', 'daemon-reload')
        run('systemctl', 'enable', '--now', name)
        print('Build protection installed: swap 4 GiB; deploy RAM max 2 GiB, swap max 2 GiB, CPU 100%.')


if __name__ == '__main__':
    main()
