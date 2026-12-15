# Guide Test Lokal

## 1. Persiapan Environtment

```powershell
cd apps/backend
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
```

## 2. Jalankan Test

PowerShell:

```powershell
.\.venv\Scripts\python -m pytest tests/ -v` | semua test
`.\.venv\Scripts\python -m pytest tests/demo_test.py -v` | hanya test tertentu
```

## Di CI
Test akan berjalan otomatis di GitHub Actions (**Backend CI → Test Backend**) setiap ada PR ke `main` atau `staging`.