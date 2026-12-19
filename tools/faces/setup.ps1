# One-time setup on Windows (PowerShell), from the repo folder:
#   powershell -ExecutionPolicy Bypass -File tools\faces\setup.ps1
# Needs Python 3.11+ and an NVIDIA graphics card with a recent driver.
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
python -m venv "$here\.venv"
& "$here\.venv\Scripts\python.exe" -m pip install --upgrade pip
# PyTorch with CUDA 12.8 (works on RTX 20- through 50-series with a current driver).
& "$here\.venv\Scripts\python.exe" -m pip install torch --index-url https://download.pytorch.org/whl/cu128
& "$here\.venv\Scripts\python.exe" -m pip install -r "$here\requirements.txt"
& "$here\.venv\Scripts\python.exe" -c "import torch; print('CUDA available:', torch.cuda.is_available(), torch.cuda.get_device_name(0) if torch.cuda.is_available() else '')"
