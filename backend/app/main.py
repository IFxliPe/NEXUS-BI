from fastapi import FastAPI

app = FastAPI(title="NEXUS BI API")


@app.get("/api/v1/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
