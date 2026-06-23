from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from contextlib import asynccontextmanager
from app.database import init_db
from app.routers import learning, checkin, knowledge, prompts, system
from app.services.scheduler import start_scheduler


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    start_scheduler()
    yield


app = FastAPI(
    title="智识岛 API",
    description="智识岛·个人版 后端服务",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/data/files", StaticFiles(directory="data/files"), name="files")

app.include_router(learning.router, prefix="/api/learning", tags=["英语学习"])
app.include_router(checkin.router, prefix="/api/checkin", tags=["打卡"])
app.include_router(checkin.focus_router, prefix="/api/focus", tags=["专注"])
app.include_router(knowledge.router, prefix="/api/knowledge", tags=["知识库"])
app.include_router(prompts.router, prefix="/api/prompts", tags=["提示词"])
app.include_router(system.router, prefix="/api/system", tags=["系统"])


@app.get("/api/health")
def health():
    return {"status": "ok"}
