"""Entrypoint compatible with Windows embeddable Python (which ignores PYTHONPATH when ._pth exists)."""
import os
import runpy
import sys

_ROOT = os.path.dirname(os.path.abspath(__file__))
if _ROOT not in sys.path:
    sys.path.insert(0, _ROOT)

runpy.run_module("krlive.service", run_name="__main__", alter_sys=True)
