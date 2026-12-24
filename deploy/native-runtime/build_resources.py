"""Fail before allocating a release when a live VPS cannot afford a build."""
from pathlib import Path


def ensure_build_memory(meminfo=Path('/proc/meminfo')):
    values = {}
    for line in meminfo.read_text().splitlines():
        name, _, value = line.partition(':')
        if name in ('MemAvailable', 'SwapFree'):
            values[name] = int(value.split()[0]) / 1024
    available = values.get('MemAvailable', 0)
    swap = values.get('SwapFree', 0)
    if available < 512 or available + swap < 3072:
        raise RuntimeError(
            f'Build refused before changing the live site: available RAM {available:.0f} MiB, '
            f'free swap {swap:.0f} MiB; require 512 MiB RAM and 3072 MiB combined. '
            'Check deploy/install-build-resources.py; do not retry an unrestricted build.'
        )
    print(f'Build memory preflight: RAM {available:.0f} MiB, swap {swap:.0f} MiB.', flush=True)


def build_environment(env):
    return {
        **env,
        'DIMOHOD_LOW_MEMORY_BUILD': '1',
        'NODE_OPTIONS': (env.get('NODE_OPTIONS', '') + ' --max-old-space-size=1024').strip(),
    }
