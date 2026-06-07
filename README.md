# Food Expiry Reminder

A small food expiry reminder app built with Gin, React, and SQLite.

## Structure

- `backend/`: Gin API server with SQLite storage.
- `frontend/`: React app built with Vite.

## Development

Backend:

```powershell
cd backend
go run .
```

Frontend:

```powershell
cd frontend
npm install
npm run dev
```

The frontend dev server proxies `/api` requests to `http://localhost:8080`.

Python frontend:

```powershell
cd python_frontend
python -m pip install -r requirements.txt
$env:API_BASE_URL="http://localhost:8081"
python -m streamlit run app.py --server.port 8501
```
