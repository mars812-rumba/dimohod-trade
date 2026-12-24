from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path

import pytest


spec = spec_from_file_location('build_resources_test', Path(__file__).parents[2] /
                               'deploy/native-runtime/build_resources.py')
resources = module_from_spec(spec)
spec.loader.exec_module(resources)


@pytest.mark.parametrize('ram,swap', [(750, 0), (400, 4096), (1024, 1024), (0, 0)])
def test_refuses_unsafe_memory_before_build(tmp_path, ram, swap):
    info = tmp_path / 'meminfo'
    info.write_text(f'MemAvailable: {ram * 1024} kB\nSwapFree: {swap * 1024} kB\n')
    with pytest.raises(RuntimeError, match='Build refused before changing the live site'):
        resources.ensure_build_memory(info)


@pytest.mark.parametrize('ram,swap', [(750, 4096), (3072, 0), (512, 2560)])
def test_allows_sufficient_ram_or_swap(tmp_path, ram, swap):
    info = tmp_path / 'meminfo'
    info.write_text(f'MemAvailable: {ram * 1024} kB\nSwapFree: {swap * 1024} kB\n')
    resources.ensure_build_memory(info)


def test_build_env_keeps_runtime_settings_and_limits_only_the_build():
    env = {'API_BASE_URL': 'http://127.0.0.1:8102', 'NODE_OPTIONS': '--trace-warnings'}
    actual = resources.build_environment(env)
    assert actual['API_BASE_URL'] == env['API_BASE_URL']
    assert actual['NODE_OPTIONS'] == '--trace-warnings --max-old-space-size=1024'
    assert actual['DIMOHOD_LOW_MEMORY_BUILD'] == '1'
    assert env == {'API_BASE_URL': 'http://127.0.0.1:8102', 'NODE_OPTIONS': '--trace-warnings'}
